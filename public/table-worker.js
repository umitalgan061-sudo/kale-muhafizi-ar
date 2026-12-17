// A single worker owns the OpenCV heap, reference and previous frame.
// Every reported pose is checked against the original table, never just the last frame.
let model;
self.onmessage = ({ data }) => {
  try {
    if (data.runtime) {
      importScripts(data.runtime);
      // This build exports a thenable resolving to itself. Do not await it.
      cv.then(() => self.postMessage({ type: 'ready' }));
      return;
    }
    if (data.reset) {
      model?.dispose();
      model = null;
      return;
    }
    const { width, height, rgba, points, epoch, scan } = data;
    const started = performance.now();
    const result = scope((own) => {
      const input = own(new cv.Mat(height, width, cv.CV_8UC4));
      input.data.set(new Uint8Array(rgba));
      const gray = own(new cv.Mat());
      cv.cvtColor(input, gray, cv.COLOR_RGBA2GRAY);
      if(scan){
        if(scan.action==='preview'){
          const candidate=surfaceCandidate(gray);
          return {type:'scan',status:candidate?'suggested':'searching',count:0,tiles:0,corners:[],candidate:candidate?.map(([x,y])=>({x:x/width,y:y/height}))??[]};
        }
        if(scan.action==='auto'){
          const candidate=surfaceCandidate(gray);
          const old=scan.candidate?.map(p=>[p.x*width,p.y*height]);
          if(!candidate||!old||old.length!==4||Math.max(...candidate.map((p,i)=>distance(p,old[i])))>Math.min(width,height)*.045)
            return {type:'scan',status:'moved',count:0,tiles:0,corners:[],candidate:[]};
          model?.dispose();model=new PlanarScan();
          return model.auto(gray,candidate);
        }
        if(scan.action==='start'){model?.dispose();model=new PlanarScan();}
        if(!(model instanceof PlanarScan))return {type:'scan',status:'lost',corners:[],count:0,tiles:0};
        return model.observe(gray,scan);
      }
      if (points) {
        model?.dispose();
        model = new Table(
          gray,
          points.map(({ x, y }) => [x * width, y * height]),
        );
        return { type: model.usable ? 'registered' : 'weak', features: model.features.length };
      }
      const pose = model.track(gray);
      if (!pose) return { type: 'lost', features: model.features.length, keyframes: model.keyframes.length };
      return { type: 'pose', points: pose.map(([x, y]) => ({ x: x / width, y: y / height })), ...model.metrics };
    });
    self.postMessage({ ...result, epoch, width, height, workerMs: performance.now() - started });
  } catch (e) {
    self.postMessage({ type: 'error', epoch: data.epoch, reason: String(e).slice(0, 200) });
  }
};

function scope(run) {
  const mats = [];
  try {
    return run((m) => {
      mats.push(m);
      return m;
    });
  } finally {
    for (const m of mats.reverse()) m.delete();
  }
}
const xy = (points, type = cv.CV_32FC2) => cv.matFromArray(points.length, 1, type, points.flat());
const at = (m, i) => [m.data32F[2 * i], m.data32F[2 * i + 1]];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function project(h, [x, y]) {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}
function spread(pts, quad, ratio) {
  const span = (a, k) => Math.max(...a.map((p) => p[k])) - Math.min(...a.map((p) => p[k]));
  return [0, 1].every((k) => span(pts, k) > span(quad, k) * ratio);
}
// Require a real two-dimensional patch of support. Bounding box tests alone
// accept diagonal lines and reject good matches when only a small crop is visible.
function area(pts) {
  let x = 0,
    y = 0,
    xx = 0,
    xy = 0,
    yy = 0;
  for (const [u, v] of pts) {
    x += u;
    y += v;
    xx += u * u;
    xy += u * v;
    yy += v * v;
  }
  const n = pts.length;
  return Math.sqrt(Math.max(0, (xx - (x * x) / n) * (yy - (y * y) / n) - (xy - (x * y) / n) ** 2)) / n;
}
function valid(quad, frame) {
  const w = frame.cols,
    h = frame.rows;
  if (
    !quad.every(
      ([x, y]) => Number.isFinite(x + y) && Math.abs(x / w - 0.5) < 6 && Math.abs(y / h - 0.5) < 6,
    )
  )
    return false;
  const turns = quad.map(([x, y], i) => {
    const [a, b] = quad[(i + 1) % 4],
      [c, d] = quad[(i + 2) % 4];
    return (a - x) * (d - y) - (b - y) * (c - x);
  });
  return Math.min(...turns) > w * h * 0.012 && Math.max(...turns) < Math.min(...turns) * 8;
}
function fit(from, to, frame, threshold = 2.5, ratio = 0.4) {
  if (from.length < 10) return null;
  return scope((own) => {
    const mask = own(new cv.Mat());
    const m = own(cv.findHomography(own(xy(from)), own(xy(to)), cv.RANSAC, threshold, mask));
    if (m.empty()) return null;
    const flags = mask.data;
    const inliers = to.filter((_, i) => flags[i]);
    if (
      inliers.length < 10 ||
      inliers.length < from.length * ratio ||
      area(inliers) < frame.rows * frame.cols * 0.0014 ||
      area(from.filter((_, i) => flags[i])) < 40
    )
      return null;
    return Array.from(m.data64F);
  });
}
function visible(h, pts, gray, margin) {
  const result = [];
  for (const p of pts) {
    const [x, y] = project(h, p);
    if (x > margin && y > margin && x < gray.cols - margin && y < gray.rows - margin) result.push(p);
  }
  return result;
}
// Distribute the reference across the table instead of concentrating all
// points around a single high-contrast mark. Keep a bounded set for each frame.
function distribute(pts, box, limit) {
  const xs = box.map((p) => p[0]),
    ys = box.map((p) => p[1]);
  const l = Math.min(...xs),
    t = Math.min(...ys);
  const dx = (Math.max(...xs) - l) / 8,
    dy = (Math.max(...ys) - t) / 8;
  const bins = Array.from({ length: 64 }, () => []);
  for (const p of pts) {
    const i = Math.min(7, Math.floor((p[0] - l) / dx)),
      j = Math.min(7, Math.floor((p[1] - t) / dy));
    bins[8 * j + i]?.push(p);
  }
  const out = [];
  while (out.length < limit) {
    const before = out.length;
    for (const bin of bins) if (bin.length && out.length < limit) out.push(bin.shift());
    if (out.length === before) break;
  }
  return out;
}
function flow(a, b, points, levels) {
  return scope((own) => {
    const target = own(new cv.Mat()),
      ok = own(new cv.Mat()),
      err = own(new cv.Mat());
    cv.calcOpticalFlowPyrLK(a, b, own(xy(points)), target, ok, err, new cv.Size(17, 17), levels);
    return points.map((_, i) => (ok.data[i] && err.data32F[i] < 32 ? at(target, i) : null));
  });
}
// Normalized patch similarity is insensitive to changes in average light level.
function agrees(a, b, p, q) {
  const x = Math.round(p[0]),
    y = Math.round(p[1]),
    u = Math.round(q[0]),
    v = Math.round(q[1]),
    w = a.cols;
  if (Math.min(x, y, u, v) < 5 || Math.max(x, u) >= w - 5 || Math.max(y, v) >= a.rows - 5) return false;
  let sa = 0,
    sb = 0,
    aa = 0,
    bb = 0,
    ab = 0;
  const left = a.data,
    right = b.data;
  for (let j = -5; j <= 5; j++)
    for (let i = -5; i <= 5; i++) {
      const m = left[(y + j) * w + x + i],
        n = right[(v + j) * w + u + i];
      sa += m;
      sb += n;
      aa += m * m;
      bb += n * n;
      ab += m * n;
    }
  const n = 121;
  return ab - (sa * sb) / n > 0.65 * Math.sqrt(Math.max(0, (aa - (sa * sa) / n) * (bb - (sb * sb) / n)));
}
// Auto-exposure can change when a hand enters the frame. Use the median
// patch offset so a partial occlusion cannot set the brightness for the table.
function matchExposure(a, b, points) {
  const left = a.data,
    right = b.data,
    w = a.cols;
  const offsets = [];
  for (const [x, y] of points) {
    const u = Math.round(x),
      v = Math.round(y);
    if (u < 3 || v < 3 || u >= w - 3 || v >= a.rows - 3) continue;
    let diff = 0;
    for (let j = -3; j <= 3; j += 2)
      for (let i = -3; i <= 3; i += 2) {
        const pos = (v + j) * w + u + i;
        diff += left[pos] - right[pos];
      }
    offsets.push(diff / 16);
  }
  offsets.sort((x, y) => x - y);
  const offset = offsets[Math.floor(offsets.length / 2)];
  if (Math.abs(offset) > 6) b.convertTo(b, -1, 1, Math.max(-60, Math.min(60, offset)));
}
function describe(gray, mask) {
  return scope((own) => {
    const orb = own(new cv.ORB());
    orb.setMaxFeatures(850);
    orb.setEdgeThreshold(17);
    orb.setFastThreshold(10);
    const keys = own(new cv.KeyPointVector()),
      descriptors = new cv.Mat();
    orb.detectAndCompute(gray, mask ?? own(new cv.Mat()), keys, descriptors);
    const points = Array.from({ length: keys.size() }, (_, i) => {
      const p = keys.get(i).pt;
      return [p.x, p.y];
    });
    return { points, descriptors };
  });
}
// Map newly observed descriptor positions into the original, immutable reference.
function inverse3(h) {
  const [a,b,c,d,e,f,g,i,j] = h;
  const inv = [e*j-f*i,c*i-b*j,b*f-c*e,f*g-d*j,a*j-c*g,c*d-a*f,d*i-e*g,b*g-a*i,a*e-b*d];
  const det = a*inv[0]+b*inv[3]+c*inv[6];
  return Number.isFinite(det) && Math.abs(det)>1e-10 ? inv.map(x=>x/det) : null;
}
const KEYFRAME_LIMIT = 3;
function keyframeQuality(metrics) {
  return metrics.matches >= 45 && metrics.support >= .64 && metrics.residualPx < 1.6;
}
function viewSignature(quad, gray) {
  return quad.flatMap(([x,y])=>[x/gray.cols,y/gray.rows]);
}
function viewDistance(a,b) {
  return Math.max(...a.map((v,i)=>Math.abs(v-b[i])));
}
class Table {
  constructor(gray, quad) {
    this.quad = quad;
    this.reference = gray.clone();
    this.previous = null;
    this.keyframes = [];
    this.keyCursor = 0;
    this.stableFrames = 0;
    this.lastKeyframeAt = -Infinity;
    this.baseView = viewSignature(quad, gray);
    this.features = scope((own) => {
      const mask = own(cv.Mat.zeros(gray.rows, gray.cols, cv.CV_8UC1));
      cv.fillConvexPoly(mask, own(xy(quad, cv.CV_32SC2)), new cv.Scalar(255));
      const kernel = own(cv.Mat.ones(13, 13, cv.CV_8UC1));
      cv.erode(mask, mask, kernel);
      const features = own(new cv.Mat());
      cv.goodFeaturesToTrack(gray, features, 1050, 0.007, 4, mask);
      this.orb = describe(gray, mask);
      return distribute(
        Array.from({ length: features.rows }, (_, i) => at(features, i)),
        quad,
        820,
      );
    });
    this.usable =
      this.features.length >= 22 && spread(this.features, quad, 0.48) && this.orb.points.length >= 18;
    const seeds = this.features.slice(0, 155);
    if (this.usable) this.remember(gray, seeds, seeds);
  }
  remember(gray, from, to) {
    this.previous?.delete();
    this.previous = gray.clone();
    this.from = from;
    this.to = to;
  }
  dispose() {
    this.reference.delete();
    this.previous?.delete();
    this.orb.descriptors.delete();
    for (const frame of this.keyframes) frame.descriptors.delete();
    this.keyframes = [];
  }
  predict(gray) {
    if (!this.previous || this.previous.cols !== gray.cols || this.previous.rows !== gray.rows)
      return null;
    const next = flow(this.previous, gray, this.to, 3);
    const from = [],
      to = [];
    next.forEach((p, i) => {
      if (p) {
        from.push(this.from[i]);
        to.push(p);
      }
    });
    return fit(from, to, gray);
  }
  recognize(gray, scale = 1, reference = this.orb) {
    return scope((own) => {
      let input = gray;
      if (scale !== 1) {
        input = own(new cv.Mat());
        cv.resize(
          gray,
          input,
          new cv.Size(Math.round(gray.cols * scale), Math.round(gray.rows * scale)),
          0,
          0,
          cv.INTER_AREA,
        );
      }
      const view = describe(input);
      own(view.descriptors);
      if (view.points.length < 12) return null;
      const matcher = own(new cv.BFMatcher(cv.NORM_HAMMING, false));
      const matches = own(new cv.DMatchVectorVector());
      matcher.knnMatch(reference.descriptors, view.descriptors, matches, 2);
      const from = [],
        to = [],
        used = new Set();
      for (let i = 0; i < matches.size(); i++) {
        const pair = own(matches.get(i));
        if (pair.size() < 2) continue;
        const best = pair.get(0);
        if (best.distance > 60 || best.distance >= 0.79 * pair.get(1).distance || used.has(best.trainIdx))
          continue;
        from.push(reference.points[best.queryIdx]);
        const [x, y] = view.points[best.trainIdx];
        to.push([((x + 0.5) * gray.cols) / input.cols - 0.5, ((y + 0.5) * gray.rows) / input.rows - 0.5]);
        used.add(best.trainIdx);
      }
      return fit(from, to, gray, 3 / scale, 0.28);
    });
  }
  verify(gray, h) {
    if (
      !h ||
      !valid(
        this.quad.map((p) => project(h, p)),
        gray,
      )
    )
      return null;
    return scope((own) => {
      const r = this.reference,
        rectified = own(new cv.Mat());
      const transform = own(cv.matFromArray(3, 3, cv.CV_64F, h));
      cv.warpPerspective(
        gray,
        rectified,
        transform,
        new cv.Size(r.cols, r.rows),
        cv.INTER_LINEAR | cv.WARP_INVERSE_MAP,
      );
      const candidates = visible(h, this.features, gray, 8).slice(0, 165);
      if (candidates.length < 14) return null;
      matchExposure(r, rectified, candidates);
      const refined = flow(r, rectified, candidates, 1);
      const from = [],
        to = [];
      candidates.forEach((p, i) => {
        const q = refined[i];
        if (!q || distance(p, q) > 8 || !agrees(r, rectified, p, q)) return;
        const t = project(h, q);
        if (t[0] < 5 || t[0] >= gray.cols - 5 || t[1] < 5 || t[1] >= gray.rows - 5) return;
        from.push(p);
        to.push(t);
      });
      if (from.length < Math.max(12, candidates.length * 0.24)) return null;
      const corrected = fit(from, to, gray, 2.4, 0.62);
      if (!corrected) return null;
      const quad = this.quad.map((p) => project(corrected, p));
      if (!valid(quad, gray)) return null;
      // Keep only geometrically consistent seeds; offscreen corners are allowed.
      const kept = from.filter((p, i) => distance(project(corrected, p), to[i]) < 2.4);
      if (kept.length < 12 || area(kept) < 75) return null;
      this.remember(
        gray,
        kept,
        kept.map((p) => project(corrected, p)),
      );
      this.lastTransform = corrected;
      const squared = from.reduce((sum, p, i) => {
        const error = distance(project(corrected, p), to[i]);
        return error < 2.4 ? sum + error * error : sum;
      }, 0);
      this.metrics = { features: this.features.length, candidates: candidates.length, matches: kept.length,
        support: kept.length / candidates.length, residualPx: Math.sqrt(squared / kept.length),
        inlierRatio: kept.length / from.length };
      return quad;
    });
  }
  // Save descriptors only, never a second raw image. A candidate must have
  // strong original-reference evidence and a distinct view; a keyframe can
  // propose a pose but can never authorize it without verify().
  rememberKeyframe(gray, pose) {
    if (!keyframeQuality(this.metrics)) { this.stableFrames = 0; return; }
    this.stableFrames++;
    const now = performance.now();
    if (this.stableFrames < 4 || now - this.lastKeyframeAt < 2400) return;
    const signature = viewSignature(pose,gray);
    if ([this.baseView,...this.keyframes.map(k=>k.signature)].some(s=>viewDistance(s,signature)<.12)) return;
    const inverse = inverse3(this.lastTransform);
    if (!inverse) return;
    this.lastKeyframeAt = now;
    scope(own=>{
      const mask = own(cv.Mat.zeros(gray.rows,gray.cols,cv.CV_8UC1));
      // Limit descriptors to neighborhoods already verified against the original.
      for (const [x,y] of this.to) cv.circle(mask,new cv.Point(Math.round(x),Math.round(y)),18,new cv.Scalar(255),-1);
      const view = describe(gray,mask);
      if(view.points.length<24) { view.descriptors.delete(); return; }
      const points = view.points.map(p=>project(inverse,p));
      if(points.some(p=>!p.every(Number.isFinite))) { view.descriptors.delete(); return; }
      if(this.keyframes.length>=KEYFRAME_LIMIT) this.keyframes.shift().descriptors.delete();
      this.keyframes.push({points,descriptors:view.descriptors,signature});
    });
  }
  track(gray) {
    let pose = this.verify(gray, this.predict(gray));
    // A rapid exposure change can break optical flow on a stationary phone.
    // Never reuse the old pose without a fresh match to the original pixels.
    if (!pose && this.previous && this.lastTransform) pose = this.verify(gray, this.lastTransform);
    if (!pose && this.keyframes.length) {
      const frame = this.keyframes[this.keyCursor++ % this.keyframes.length];
      pose = this.verify(gray, this.recognize(gray, 1, frame));
    }
    if (!pose) {
      for (const scale of this.near ? [0.48, 1, 0.3] : [1, 0.48, 0.3]) {
        pose = this.verify(gray, this.recognize(gray, scale));
        if (pose) break;
      }
    }
    if (!pose) {
      this.previous?.delete();
      this.previous = null;
      this.stableFrames = 0;
    } else {
      this.near = area(pose) > area(this.quad) * 3;
      this.rememberKeyframe(gray,pose);
      this.metrics.keyframes = this.keyframes.length;
    }
    return pose;
  }
}

 
// Bounded planar atlas. Each tile has its own verified image patches and a
// transform to the immutable seed coordinate system. This is not metric SLAM.
const SCAN_TILES=6;
function mul3(a,b){
 return Array.from({length:9},(_,k)=>{const i=Math.floor(k/3),j=k%3;return a[i*3]*b[j]+a[i*3+1]*b[j+3]+a[i*3+2]*b[j+6];});
}
function scanQuad(points){
 if(points.length!==4||points.some(p=>!p.every(Number.isFinite)))return false;
 const turns=points.map((a,i)=>{const b=points[(i+1)%4],c=points[(i+2)%4];return (b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);});
 return Math.min(...turns)>100&&Math.max(...turns)<Math.min(...turns)*20;
}
function insideScanQuad(p,quad,margin=0){
 if(!p.every(Number.isFinite)||!scanQuad(quad))return false;
 return quad.every((a,i)=>{
  const b=quad[(i+1)%4],dx=b[0]-a[0],dy=b[1]-a[1];
  return (dx*(p[1]-a[1])-dy*(p[0]-a[0]))/Math.hypot(dx,dy)>margin;
 });
}
function tileQuad(gray,first){
 const w=gray.cols,h=gray.rows;
 const x=first?Math.max(w*.04,first[0]+w*.025):w*.20;
 const y=first?Math.max(h*.05,first[1]+h*.025):h*.23;
 const r=first?Math.min(w*.96,x+w*.64):w*.80;
 const b=first?Math.min(h*.95,y+h*.40):h*.77;
 return r-x>w*.20&&b-y>h*.15?[[x,y],[r,y],[r,b],[x,b]]:null;
}
// Sample coverage in the selected seed-coordinate quadrilateral. This is
// coverage of verified reference patches, not metric table area.
function scanSamples(quad,n=12){
 if(!scanQuad(quad))return [];
 const [a,b,c,d]=quad,out=[];
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  const u=(i+.5)/n,v=(j+.5)/n;
  out.push([0,1].map(k=>(1-v)*((1-u)*a[k]+u*b[k])+v*((1-u)*d[k]+u*c[k])));
 }return out;
}
function coverageCells(samples,tiles){
 return samples.map(p=>tiles.some(t=>insideScanQuad(p,t.rootQuad)));
}
function coverageScore(samples,tiles){
 return coverageCells(samples,tiles).filter(Boolean).length;
}
function predictedVisibility(tile,h,gray){
 if(!tile?.rootQuad)return 0;
 const points=scanSamples(tile.rootQuad,4).map(p=>project(h,p));
 return points.filter(([x,y])=>x>8&&y>8&&x<gray.cols-8&&y<gray.rows-8).length/Math.max(1,points.length);
}
function poseAgreement(a,b,samples,gray){
 const errors=samples.map(p=>[project(a,p),project(b,p)]).filter(([q,r])=>
  [q,r].every(([x,y])=>Number.isFinite(x+y)&&x>=0&&y>=0&&x<gray.cols&&y<gray.rows))
  .map(([q,r])=>distance(q,r)).sort((x,y)=>x-y);
 // Compare observed overlap rather than far offscreen extrapolated corners.
 if(errors.length<4)return null;
 return {median:errors[Math.floor(errors.length/2)],p90:errors[Math.floor((errors.length-1)*.9)],samples:errors.length};
}
function chooseReplacement(samples,tiles,newTile,parent){
 if(!samples.length)return -1;
 const current=coverageScore(samples,tiles);
 let best=-1,bestGain=0;
 for(let i=1;i<tiles.length;i++){
  const old=tiles[i];
  if(old===parent||tiles.some(t=>t.parent===old.id))continue;
  const candidate=tiles.filter((_,j)=>j!==i).concat(newTile);
  const gain=coverageScore(samples,candidate)-current;
  if(gain>bestGain&&gain>=Math.max(4,Math.ceil(samples.length*.035))){best=i;bestGain=gain;}
 }
 return best;
}
class PlanarScan{
 constructor(){this.tiles=[];this.corners=[];this.keyframes=[];this.finished=false;this.preferred=0;this.stable=0;this.lastLearn=-Infinity;this.nextTileId=1;}
 dispose(){for(const t of this.tiles)t.table.dispose();this.tiles=[];}
 get features(){return this.tiles[0]?.table.features??[];}
 addTile(gray,quad,rootToFrame,parent=null){
  const inverse=inverse3(rootToFrame);
  if(!quad||!inverse)return false;
  const rootQuad=quad.map(p=>project(inverse,p));
  if(!scanQuad(rootQuad))return false;
  const center=project(inverse,[(quad[0][0]+quad[2][0])/2,(quad[0][1]+quad[2][1])/2]);
  const tile={rootToFrame,rootQuad,center,id:this.nextTileId++,parent:parent?.id??null};
  const full=this.tiles.length>=SCAN_TILES;
  const replacement=full&&this.finished?chooseReplacement(scanSamples(this.corners),this.tiles,tile,parent):-1;
  if(full&&replacement<0)return false;
  const table=new Table(gray,quad);
  if(!table.usable){table.dispose();return false;}
  tile.table=table;
  if(replacement>=0){this.tiles[replacement].table.dispose();this.tiles[replacement]=tile;}
  else this.tiles.push(tile);
  return true;
 }
 locate(gray){
  const order=[this.preferred,0,...this.tiles.map((_,i)=>i)].filter((v,i,a)=>a.indexOf(v)===i);
  const attempted=new Set();
  const match=i=>{
   attempted.add(i);const tile=this.tiles[i];if(!tile)return null;
   const pose=tile.table.track(gray);if(!pose)return null;
   const h=mul3(tile.table.lastTransform,tile.rootToFrame);
   return inverse3(h)?{h,i,metrics:tile.table.metrics}:null;
  };
  let found=null;
  for(const i of order){found=match(i);if(found)break;}
  if(!found)return null;
  // Independently verify one additional overlapping tile, including when
  // the seed itself was the primary match. Never turn a disagreement into
  // learning. Limit the additional worker cost to two attempted references.
  const alternatives=this.tiles.map((tile,i)=>({i,coverage:predictedVisibility(tile,found.h,gray)}))
   .filter(v=>!attempted.has(v.i)&&v.coverage>=.25).sort((a,b)=>(a.i===0?-1:b.i===0?1:b.coverage-a.coverage));
  let verified=1,agreement=null;
  for(const candidate of alternatives.slice(0,2)){
   const other=match(candidate.i);if(!other)continue;
   const samples=[...scanSamples(this.tiles[found.i].rootQuad,5),...scanSamples(this.tiles[other.i].rootQuad,5)];
   const compared=poseAgreement(found.h,other.h,samples,gray);
   if(!compared)continue;
   if(compared.median>5||compared.p90>12){this.stable=0;return null;}
   agreement=compared;verified=2;
   if(other.i===0)found=other;
   break;
  }
  this.preferred=found.i;
  const samples=this.finished?scanSamples(this.corners):[];
  this.metrics={...found.metrics,keyframes:this.tiles.length-1,verifiedTiles:verified,
   agreementPx:agreement?.median??null,mapCoverage:samples.length?coverageScore(samples,this.tiles)/samples.length:null};
  return found;
 }
 auto(gray,quad){
  if(!this.addTile(gray,quad,[1,0,0,0,1,0,0,0,1]))return this.result(gray,null,'weak');
  this.corners=quad;this.finished=true;return {...this.result(gray,[1,0,0,0,1,0,0,0,1],'complete'),type:'scan-complete'};
 }
 observe(gray,cmd){
  const tap=cmd.point?[cmd.point.x*gray.cols,cmd.point.y*gray.rows]:null;
  if(cmd.action==='start'){
   if(!tap||!this.addTile(gray,tileQuad(gray,tap),[1,0,0,0,1,0,0,0,1]))return this.result(gray,null,'weak');
   this.corners=[tap];return this.result(gray,[1,0,0,0,1,0,0,0,1],'ok');
  }
  if(cmd.action==='undo'){this.corners.pop();if(!this.corners.length){this.dispose();return this.result(gray,null,'empty');}}
  if(!this.tiles.length)return this.result(gray,null,'weak');
  const located=this.locate(gray);
  if(!located){this.stable=0;return this.result(gray,null,'lost');}
  const {h,metrics}=located,inv=inverse3(h);
  if(!this.finished&&cmd.action==='tap'&&tap){
   const point=project(inv,tap);
   if(!point.every(Number.isFinite)||this.corners.some(p=>distance(p,point)<12))return this.result(gray,h,'duplicate');
   const next=[...this.corners,point];
   if(next.length===4&&!scanQuad(next))return this.result(gray,h,'invalid');
   this.corners=next;
   if(next.length===4){
    const projected=next.map(p=>project(h,p));
    // Large/offscreen quads are allowed; only reject invalid/degenerate geometry.
    if(!projected.every(p=>p.every(Number.isFinite))){this.corners.pop();return this.result(gray,h,'invalid');}
    this.finished=true;
    return {...this.result(gray,h,'complete'),type:'scan-complete'};
   }
  }
  this.learnTile(gray,located);
  return this.result(gray,h,'ok');
 }
 // Continue refining during active gameplay, but never extend the selected
 // game boundary. A new tile must lie within it and overlap verified pixels.
 learnTile(gray,located){
  if(!located||!keyframeQuality(located.metrics)){this.stable=0;return;}
  if(this.tiles.length>=SCAN_TILES&&!this.finished)return;
  this.stable++;
  const {h}=located,inv=inverse3(h),now=performance.now();
  if(!inv)return;
  const center=project(inv,[gray.cols/2,gray.rows/2]);
  if(this.stable<3||now-this.lastLearn<=1400||!center.every(Number.isFinite)||
    !this.tiles.every(t=>distance(t.center,center)>Math.min(gray.cols,gray.rows)*.23))return;
  const quad=tileQuad(gray,null),support=this.tiles[located.i].table.to??[];
  if(!quad)return;
  if(this.finished&&!quad.every(q=>insideScanQuad(project(inv,q),this.corners,4)))return;
  if(support.filter(([x,y])=>x>quad[0][0]&&x<quad[2][0]&&y>quad[0][1]&&y<quad[2][1]).length<18)return;
  this.lastLearn=now;
  if(this.addTile(gray,quad,h,this.tiles[located.i])){this.stable=0;this.metrics.keyframes=this.tiles.length-1;const samples=this.finished?scanSamples(this.corners):[];this.metrics.mapCoverage=samples.length?coverageScore(samples,this.tiles)/samples.length:null;}
 }
 result(gray,h,status){
  return {type:'scan',status,count:this.corners.length,tiles:this.tiles.length,
   corners:h?this.corners.map(p=>project(h,p)).map(([x,y])=>({x:x/gray.cols,y:y/gray.rows})):[],
   ...this.metrics};
 }
 track(gray){
  const located=this.locate(gray);if(!located||!this.finished){this.stable=0;return null;}
  this.learnTile(gray,located);
  const quad=this.corners.map(p=>project(located.h,p));
  return quad.every(p=>p.every(Number.isFinite))?quad:null;
 }
}

 
// Geometric proposal only, never proof of a horizontal physical table.
function orderedRect(points){
 const cx=points.reduce((s,p)=>s+p[0],0)/4,cy=points.reduce((s,p)=>s+p[1],0)/4;
 const ordered=points.slice().sort((a,b)=>Math.atan2(a[1]-cy,a[0]-cx)-Math.atan2(b[1]-cy,b[0]-cx));
 let i=0;for(let j=1;j<4;j++)if(ordered[j][0]+ordered[j][1]<ordered[i][0]+ordered[i][1])i=j;
 return [...ordered.slice(i),...ordered.slice(0,i)];
}
function surfaceCandidate(gray){
 try{return scope(own=>{
  const blurred=own(new cv.Mat()),edges=own(new cv.Mat());
  cv.GaussianBlur(gray,blurred,new cv.Size(5,5),0);
  cv.Canny(blurred,edges,45,120);
  const kernel=own(cv.Mat.ones(3,3,cv.CV_8UC1));cv.dilate(edges,edges,kernel);
  const contours=own(new cv.MatVector()),hierarchy=own(new cv.Mat());
  cv.findContours(edges,contours,hierarchy,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE);
  let best=null,largest=gray.rows*gray.cols*.14;
  for(let i=0;i<Math.min(contours.size(),400);i++){
   const contour=contours.get(i);
   try{
    const a=Math.abs(cv.contourArea(contour));if(a<largest||a>gray.rows*gray.cols*.87)continue;
    const approx=new cv.Mat();
    try{
     cv.approxPolyDP(contour,approx,.022*cv.arcLength(contour,true),true);
     if(approx.rows!==4||!cv.isContourConvex(approx))continue;
     const q=orderedRect(Array.from({length:4},(_,j)=>[approx.data32S[j*2],approx.data32S[j*2+1]]));
     if(!scanQuad(q)||q.some(([x,y])=>x<8||y<8||x>gray.cols-8||y>gray.rows-8))continue;
     if(q.some((v,j)=>distance(v,q[(j+1)%4])<Math.min(gray.cols,gray.rows)*.17))continue;
     best=q;largest=a;
    }finally{approx.delete();}
   }finally{contour.delete();}
  }
  return best;
 });}catch{return null;}
}
