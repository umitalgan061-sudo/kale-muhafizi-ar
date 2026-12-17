// Feed a real video track with repeatable, moving features instead of the
// generic Chromium colour bars. No changes to the production tracker.
export function installTableCamera() {
  const source = document.createElement('canvas');
  source.width = 390;
  source.height = 844;
  const ctx = source.getContext('2d');
  const table = document.createElement('canvas');
  table.width = 350;
  table.height = 416;
  const brush = table.getContext('2d');
  brush.fillStyle = '#d7b695';
  brush.fillRect(0, 0, 350, 416);
  let seed = 4;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 850; i++) {
    brush.fillStyle = 'hsl(' + Math.round(rand() * 50) + ' 30% ' + Math.round(rand() * 90 + 5) + '%)';
    brush.beginPath();
    brush.arc(rand() * 350, rand() * 416, rand() * 9 + 1, 0, 2 * Math.PI);
    brush.fill();
  }
  const draw = () => {
    const scene = window.testScene;
    ctx.fillStyle = '#9b8f81';
    ctx.fillRect(0, 0, 390, 844);
    if (scene === 'flat') return;
    if (scene === 'floor') {
      ctx.strokeStyle = '#665549';
      ctx.lineWidth = 4;
      for (let x = -780; x < 860; x += 94)
        for (let dir of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + dir * 500, 844);
          ctx.stroke();
        }
      return;
    }
    ctx.save();
    ctx.translate(195 + scene.x, 450 + scene.y);
    ctx.rotate(scene.angle);
    ctx.scale(scene.scale, scene.scale);
    ctx.drawImage(table, -175, -208);
    ctx.restore();
  };
  window.testScene = 'flat';
  draw();
  const stream = source.captureStream(25);
  const timer = setInterval(draw, 40);
  const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
    configurable: true,
    value: async (options) => {
      const camera = await real(options);
      camera.getTracks().forEach((t) => t.stop());
      return stream;
    },
  });
  window.finishCameraTest = () => clearInterval(timer);
}

// Exercise return from out of frame, perspective and large rotations.
export async function testMap() {
  const map = document.querySelector('canvas');
  const base = document.createElement('canvas');
  base.width = 640;
  base.height = 480;
  const c = base.getContext('2d', { willReadFrequently: true });
  // Render the trapezoid as one image before rotation. Rotating one-pixel
  // strips separately leaves artificial gaps on hardware-accelerated canvases.
  const paper = document.createElement('canvas');
  paper.width = 680;
  paper.height = 290;
  const projection = paper.getContext('2d', { willReadFrequently: true });
  const worker = new Worker('table-worker.js');
  const send = (payload) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Table worker timed out')), 45000);
      worker.onmessage = (e) => {
        clearTimeout(timer);
        resolve(e.data);
      };
      worker.onerror = () => {
        clearTimeout(timer);
        reject(Error('Table worker error'));
      };
      worker.postMessage(payload);
    });
  await send({ runtime: new URL('opencv-4.12.js', location.href).href });
  const summary = [];
  for (const [i, [scale, angle, tilt, pan = 0, occluded = false]] of [
    [1, 0, 0.12],
    [0.9, 5, 0.2],
    [0, 0, 0],
    [0.69, 21, 0.14],
    [0.61, 25, 0.12],
    [0, 0, 0],
    [0.72, 176, 0.1],
    [0, 0, 0],
    [0.75, 90, 0.08],
    [1, 0, 0.3],
    [0, 0, 0],
    [1, 0, 0.12],
    ...[1.12, 1.3, 1.5, 1.7, 1.9, 2.1, 2.35, 2.6, 2.9, 3.2, 3.6, 4, 4.5].map((n) => [n, 0, 0.12]),
    [0, 0, 0],
    [3, 0, 0.12],
    [3, 0, 0.12, 0, true],
    [0, 0, 0],
    [2.5, 7, 0.15, 0, true],
    [0, 0, 0],
    [2.5, 7, 0.15],
    [1.6, 6, 0.12, 150],
    [2.5, 0, 0.12, 310],
    [2.5, 0, 0.12, 420],
    [2.5, 0, 0.12, 510],
    [0, 0, 0],
    [1, 0, 0.12],
  ].entries()) {
    c.fillStyle = '#bbb';
    c.fillRect(0, 0, 640, 480);
    c.save();
    c.translate(320 + pan, 240);
    c.rotate((angle * Math.PI) / 180);
    c.scale(scale, scale);
    projection.clearRect(0, 0, 680, 290);
    const rows = 290;
    for (let y = 0; y < rows; y++) {
      const v = y / rows;
      const w = 510 * (1 - tilt + 2 * tilt * v);
      projection.drawImage(
        map,
        0,
        (((1 + tilt) * v) / (1 - tilt + 2 * tilt * v)) * 1200,
        1800,
        5,
        340 - w / 2,
        y,
        w,
        1,
      );
    }
    c.drawImage(paper, -340, -145);
    c.restore();
    if (occluded) {
      // Partial hand occlusion plus an exposure change at close range.
      c.fillStyle = 'rgba(0,0,0,.18)';
      c.fillRect(0, 0, 640, 480);
      c.fillStyle = '#bf845c';
      c.fillRect(190, 210, 230, 270);
    }
    const points =
      i === 0
        ? [
            { x: (320 - 255 * 0.88) / 640, y: 95 / 480 },
            { x: (320 + 255 * 0.88) / 640, y: 95 / 480 },
            { x: (320 + 255 * 1.12) / 640, y: 385 / 480 },
            { x: (320 - 255 * 1.12) / 640, y: 385 / 480 },
          ]
        : undefined;
    const result = await send({
      rgba: c.getImageData(0, 0, 640, 480).data,
      width: 640,
      height: 480,
      points,
    });
    const expected = i === 0 ? 'registered' : scale ? 'pose' : 'lost';
    if (result.type !== expected)
      throw Error(JSON.stringify({ scale, angle, tilt, pan, occluded, expected, result }));
    if (result.points) {
      const r = (angle * Math.PI) / 180;
      const error = Math.max(
        ...result.points.map((p, k) => {
          const x = (k === 0 || k === 3 ? -255 : 255) * (k < 2 ? 1 - tilt : 1 + tilt);
          const y = k < 2 ? -145 : 145;
          return Math.hypot(
            640 * p.x - 320 - pan - scale * (x * Math.cos(r) - y * Math.sin(r)),
            480 * p.y - 240 - scale * (x * Math.sin(r) + y * Math.cos(r)),
          );
        }),
      );
      if (error > 9) throw Error(JSON.stringify({ scale, angle, tilt, pan, occluded, error }));
      summary.push(error);
    }
  }
  worker.terminate();
  return Math.max(...summary);
}

 
export async function testWideScan(){
 const c=document.createElement('canvas');c.width=640;c.height=480;
 const ctx=c.getContext('2d',{willReadFrequently:true});
 const source=document.createElement('canvas');source.width=1100;source.height=700;
 const s=source.getContext('2d');s.fillStyle='#c8a988';s.fillRect(0,0,1100,700);
 let seed=27;const rnd=()=> (seed=seed*16807%2147483647)/2147483647;
 for(let i=0;i<8500;i++){
  s.fillStyle='hsl('+Math.floor(rnd()*60)+' 35% '+Math.floor(15+rnd()*75)+'%)';
  s.beginPath();s.arc(rnd()*1100,rnd()*700,1+rnd()*5,0,Math.PI*2);s.fill();
 }
 const worker=new Worker('table-worker.js');
 const send=payload=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Error('Wide scan worker timeout')),45000);
  worker.onmessage=e=>{clearTimeout(timer);resolve(e.data)};
  worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message))};worker.postMessage(payload);
 });
 const frame=async(x,y,action,point)=>{
  ctx.clearRect(0,0,640,480);ctx.drawImage(source,-x,-y);
  const scan=action?{action}:undefined;if(point)scan.point={x:(point[0]-x)/640,y:(point[1]-y)/480};
  return send({rgba:ctx.getImageData(0,0,640,480).data,width:640,height:480,scan});
 };
 try{
  await send({runtime:new URL('opencv-4.12.js',location.href).href});
  // Verify actual boundary detection, not merely an empty fallback.
  ctx.fillStyle='#202020';ctx.fillRect(0,0,640,480);
  ctx.drawImage(source,0,0,500,350,70,65,500,350);
  let r=await send({rgba:ctx.getImageData(0,0,640,480).data,width:640,height:480,scan:{action:'preview'}});
  if(r.candidate?.length!==4)throw Error('surface proposal '+JSON.stringify(r));
  const candidate=r.candidate;
  r=await send({rgba:ctx.getImageData(0,0,640,480).data,width:640,height:480,scan:{action:'auto',candidate:candidate.map(p=>({...p,x:p.x+.15}))}});
  if(r.status!=='moved')throw Error('stale auto proposal accepted '+JSON.stringify(r));
  r=await send({rgba:ctx.getImageData(0,0,640,480).data,width:640,height:480,scan:{action:'auto',candidate}});
  if(r.type!=='scan-complete')throw Error('auto confirmation '+JSON.stringify(r));
  const q=[[80,90],[850,90],[850,550],[80,550]];
  r=await frame(0,0,'start',q[0]);if(r.count!==1)throw Error('wide start '+JSON.stringify(r));
  for(let i=0;i<5;i++){r=await frame(195,0,'observe');if(r.status!=='ok')throw Error('wide learn '+JSON.stringify(r));}
  r=await frame(255,0,'tap',q[1]);if(r.count!==2)throw Error('wide right '+JSON.stringify(r));
  for(let i=0;i<5;i++){r=await frame(255,120,'observe');if(r.status!=='ok')throw Error('wide down '+JSON.stringify(r));}
  r=await frame(255,120,'tap',q[2]);if(r.count!==3)throw Error('wide bottom right '+JSON.stringify(r));
  for(let i=0;i<4;i++)r=await frame(0,120,'observe');
  r=await frame(0,120,'tap',q[3]);if(r.type!=='scan-complete')throw Error('wide complete '+JSON.stringify(r));
  const maxError=Math.max(...r.corners.map((p,i)=>Math.hypot(p.x*640-q[i][0],p.y*480+120-q[i][1])));
  if(maxError>12)throw Error('wide map error '+maxError);
  if(r.corners[1].x<=1||r.corners[0].y>=0)throw Error('expected offscreen corners');
  const tiles=r.tiles;
  r=await frame(255,120,null);if(r.type!=='pose')throw Error('play map '+JSON.stringify(r));
  if(!(r.mapCoverage>0&&r.mapCoverage<=1)||!(r.verifiedTiles>=1))throw Error('atlas coverage '+JSON.stringify(r));
  ctx.fillStyle='#777';ctx.fillRect(0,0,640,480);
  r=await send({rgba:ctx.getImageData(0,0,640,480).data,width:640,height:480});
  if(r.type!=='lost')throw Error('flat surface incorrectly accepted '+JSON.stringify(r));
  r=await frame(255,120,null);if(r.type!=='pose')throw Error('play reacquisition '+JSON.stringify(r));
  return {maxError,tiles,reacquired:true};
 }finally{worker.terminate();}
}
