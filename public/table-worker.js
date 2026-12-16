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
    const { width, height, rgba, points, epoch } = data;
    const result = scope((own) => {
      const input = own(new cv.Mat(height, width, cv.CV_8UC4));
      input.data.set(new Uint8Array(rgba));
      const gray = own(new cv.Mat());
      cv.cvtColor(input, gray, cv.COLOR_RGBA2GRAY);
      if (points) {
        model?.dispose();
        model = new Table(
          gray,
          points.map(({ x, y }) => [x * width, y * height]),
        );
        return { type: model.usable ? 'registered' : 'weak', features: model.features.length };
      }
      const pose = model.track(gray);
      if (!pose) return { type: 'lost' };
      return { type: 'pose', points: pose.map(([x, y]) => ({ x: x / width, y: y / height })) };
    });
    self.postMessage({ ...result, epoch });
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
function valid(quad, frame) {
  // Reject flipped, collapsed, distant or grossly extrapolated homographies.
  const w = frame.cols,
    h = frame.rows;
  if (!quad.every(([x, y]) => x >= -w && x <= 2 * w && y >= -h && y <= 2 * h)) return false;
  const turns = quad.map(([x, y], i) => {
    const [a, b] = quad[(i + 1) % 4],
      [c, d] = quad[(i + 2) % 4];
    return (a - x) * (d - y) - (b - y) * (c - x);
  });
  return Math.min(...turns) > w * h * 0.012 && Math.max(...turns) < Math.min(...turns) * 7;
}
function fit(from, to, quad, threshold = 2.5) {
  if (from.length < 10) return null;
  return scope((own) => {
    const mask = own(new cv.Mat());
    const m = own(cv.findHomography(own(xy(from)), own(xy(to)), cv.RANSAC, threshold, mask));
    if (m.empty()) return null;
    const inliers = from.filter((_, i) => mask.data[i]);
    if (inliers.length < 10 || inliers.length < from.length * 0.4 || !spread(inliers, quad, 0.32))
      return null;
    return Array.from(m.data64F);
  });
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
class Table {
  constructor(gray, quad) {
    this.quad = quad;
    this.reference = gray.clone();
    this.previous = null;
    this.features = scope((own) => {
      const mask = own(cv.Mat.zeros(gray.rows, gray.cols, cv.CV_8UC1));
      cv.fillConvexPoly(mask, own(xy(quad, cv.CV_32SC2)), new cv.Scalar(255));
      const kernel = own(cv.Mat.ones(13, 13, cv.CV_8UC1));
      cv.erode(mask, mask, kernel);
      const features = own(new cv.Mat());
      cv.goodFeaturesToTrack(gray, features, 150, 0.012, 7, mask);
      this.orb = describe(gray, mask);
      return Array.from({ length: features.rows }, (_, i) => at(features, i));
    });
    this.usable =
      this.features.length >= 22 && spread(this.features, quad, 0.48) && this.orb.points.length >= 18;
    if (this.usable) this.remember(gray, this.features, this.features);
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
    return fit(from, to, this.quad);
  }
  recognize(gray) {
    return scope((own) => {
      const view = describe(gray);
      own(view.descriptors);
      if (view.points.length < 12) return null;
      const matcher = own(new cv.BFMatcher(cv.NORM_HAMMING, false));
      const matches = own(new cv.DMatchVectorVector());
      matcher.knnMatch(this.orb.descriptors, view.descriptors, matches, 2);
      const from = [],
        to = [],
        used = new Set();
      for (let i = 0; i < matches.size(); i++) {
        const pair = own(matches.get(i));
        if (pair.size() < 2) continue;
        const best = pair.get(0);
        if (best.distance > 60 || best.distance >= 0.79 * pair.get(1).distance || used.has(best.trainIdx))
          continue;
        from.push(this.orb.points[best.queryIdx]);
        to.push(view.points[best.trainIdx]);
        used.add(best.trainIdx);
      }
      return fit(from, to, this.quad, 3);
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
      const refined = flow(r, rectified, this.features, 1);
      const from = [],
        to = [];
      this.features.forEach((p, i) => {
        const q = refined[i];
        if (!q || distance(p, q) > 8 || !agrees(r, rectified, p, q)) return;
        const t = project(h, q);
        if (t[0] < 5 || t[0] >= gray.cols - 5 || t[1] < 5 || t[1] >= gray.rows - 5) return;
        from.push(p);
        to.push(t);
      });
      if (from.length < Math.max(12, this.features.length * 0.21)) return null;
      const corrected = fit(from, to, this.quad, 1.9);
      if (!corrected) return null;
      const quad = this.quad.map((p) => project(corrected, p));
      if (!valid(quad, gray)) return null;
      const center = project(corrected, this.center());
      if (center[0] < 0 || center[0] > gray.cols || center[1] < 0 || center[1] > gray.rows) return null;
      this.remember(gray, from, to);
      return quad;
    });
  }
  center() {
    return [0, 1].map((i) => this.quad.reduce((sum, p) => sum + p[i] / 4, 0));
  }
  track(gray) {
    const pose = this.verify(gray, this.predict(gray)) || this.verify(gray, this.recognize(gray));
    if (!pose) {
      this.previous?.delete();
      this.previous = null;
    }
    return pose;
  }
}
