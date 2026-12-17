import * as THREE from 'three';
const HALF_X=.375,HALF_Z=.25,MARGIN=.015;
export function poseDelta(a,b){
 const p=new THREE.Vector3().setFromMatrixPosition(a),q=new THREE.Vector3().setFromMatrixPosition(b);
 const qa=new THREE.Quaternion().setFromRotationMatrix(a),qb=new THREE.Quaternion().setFromRotationMatrix(b);
 return {shift:p.distanceTo(q),angle:qa.angleTo(qb)*180/Math.PI};
}
function edgeDistance(x,z,a,b){
 const dx=b.x-a.x,dz=b.z-a.z,d=dx*dx+dz*dz;
 const t=d?Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/d)):0;
 return Math.hypot(x-a.x-t*dx,z-a.z-t*dz);
}
export function insidePolygon(x,z,polygon,margin=0){
 if(!Number.isFinite(x)||!Number.isFinite(z)||!Array.isArray(polygon)||polygon.length<3||
  polygon.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.z)))return false;
 let inside=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const a=polygon[i],b=polygon[j];
  if(edgeDistance(x,z,a,b)<margin)return false;
  if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)inside=!inside;
 }
 return inside;
}
// Check the entire sampled footprint in the plane's local x/z frame.
// A polygon is only the device's observed extent, not proof of table identity.
export function assessPlane(frame,reference,candidate,halfX=HALF_X,halfZ=HALF_Z){
 let planes;
 try{planes=frame.detectedPlanes;}catch{return 'unknown';}
 if(!planes)return 'unknown';
 let matched=false,count=0;
 for(const plane of planes){
  if(++count>32)break;
  try{
   if(plane.orientation&&plane.orientation!=='horizontal')continue;
   const pose=frame.getPose(plane.planeSpace,reference);
   if(!pose||pose.emulatedPosition)continue;
   const m=pose.transform.matrix;
   if(!m||m.length!==16||!Array.from(m).every(Number.isFinite)||m[5]<.94)continue;
   const transform=new THREE.Matrix4().fromArray(m);
   if(Math.abs(transform.determinant())<1e-9)continue;
   const local=transform.invert().multiply(candidate);
   const center=new THREE.Vector3().setFromMatrixPosition(local),poly=Array.from(plane.polygon??[]);
   if(poly.length>256||Math.abs(center.y)>.035||!insidePolygon(center.x,center.z,poly))continue;
   matched=true;
   let fits=true;
   for(let i=0;i<=8&&fits;i++)for(let j=0;j<=8;j++){
    const p=new THREE.Vector3((i/4-1)*halfX,0,(j/4-1)*halfZ).applyMatrix4(local);
    if(Math.abs(p.y)>.04||!insidePolygon(p.x,p.z,poly,MARGIN)){fits=false;break;}
   }
   if(fits)return 'fits';
  }catch{/* missing or malformed optional frame feature */}
 }
 return matched?'too-small':'unknown';
}

 
// Four independent XR hit positions define a gravity-aligned rectangular
// arena. Fit a conservative inner rectangle, preserving a uniform scale.
export function fitCornerArena(points){
 if(points.length!==4||points.some(p=>![p?.x,p?.y,p?.z].every(Number.isFinite)))return null;
 const q=points.map(p=>new THREE.Vector3(p.x,p.y,p.z));
 const center=q.reduce((s,v)=>s.add(v),new THREE.Vector3()).multiplyScalar(.25);
 if(q.some(v=>Math.abs(v.y-center.y)>.035))return null;
 const edges=q.map((v,i)=>q[(i+1)%4].clone().sub(v).setY(0));
 const lengths=edges.map(e=>e.length());
 if(lengths.some(v=>v<.28||v>3.1))return null;
 if(Math.abs(lengths[0]-lengths[2])>Math.max(lengths[0],lengths[2])*.15||
    Math.abs(lengths[1]-lengths[3])>Math.max(lengths[1],lengths[3])*.15)return null;
 const dirs=edges.map(e=>e.clone().normalize());
 if(dirs.some((v,i)=>Math.abs(v.dot(dirs[(i+1)%4]))>.22)||
    dirs[0].dot(dirs[2])>-.97||dirs[1].dot(dirs[3])>-.97)return null;
 const up=new THREE.Vector3(0,1,0),x=dirs[0].clone().sub(dirs[2]).normalize();
 const z=x.clone().cross(up).normalize();
 if(z.dot(dirs[1])<.94)return null;
 // Project selected corners to the fitted axes; do not extrapolate beyond
 // the inward-most observed edge. Reserve a small physical safety margin.
 const local=q.map(v=>{const d=v.clone().sub(center);return [d.dot(x),d.dot(z)];});
 const left=Math.max(local[0][0],local[3][0])+.015,right=Math.min(local[1][0],local[2][0])-.015;
 const top=Math.max(local[0][1],local[1][1])+.015,bottom=Math.min(local[2][1],local[3][1])-.015;
 const width=right-left,depth=bottom-top;
 if(width<.28||depth<.25||width/depth<.55||width/depth>3||width*depth>6)return null;
 center.addScaledVector(x,(left+right)/2).addScaledVector(z,(top+bottom)/2);
 const scale=Math.sqrt(width*depth/1.5);
 return {pose:new THREE.Matrix4().makeBasis(x,up,z).setPosition(center),width,depth,scale,
  bounds:{width:width/scale,height:depth/scale}};
}
