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
export function assessPlane(frame,reference,candidate){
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
    const p=new THREE.Vector3((i/4-1)*HALF_X,0,(j/4-1)*HALF_Z).applyMatrix4(local);
    if(Math.abs(p.y)>.04||!insidePolygon(p.x,p.z,poly,MARGIN)){fits=false;break;}
   }
   if(fits)return 'fits';
  }catch{/* missing or malformed optional frame feature */}
 }
 return matched?'too-small':'unknown';
}
