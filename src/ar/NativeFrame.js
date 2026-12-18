import * as THREE from 'three';
import {insidePolygon} from './XRPlacement.js';
export const MAX_FRAME_AGE=150;
const finite=m=>Array.isArray(m)&&m.length===16&&m.every(Number.isFinite);
export function rigid(m,horizontal=false){
 if(!finite(m)||Math.abs(m[3])+Math.abs(m[7])+Math.abs(m[11])+Math.abs(m[15]-1)>1e-3)return false;
 const a=new THREE.Vector3(...m.slice(0,3)),b=new THREE.Vector3(...m.slice(4,7)),c=new THREE.Vector3(...m.slice(8,11));
 return [a,b,c].every(v=>Math.abs(v.length()-1)<.005)&&Math.max(Math.abs(a.dot(b)),Math.abs(a.dot(c)),Math.abs(b.dot(c)))<.005&&
 Math.abs(a.clone().cross(b).dot(c)-1)<.01&&(!horizontal||b.y>.97);
}
export function perspective(m){
 return finite(m)&&m[0]>0&&m[5]>0&&Math.abs(m[11]+1)<.01&&Math.abs(m[15])<.001&&Math.abs(new THREE.Matrix4().fromArray(m).determinant())>1e-6;
}
export function validPlane(p){
 return p&&typeof p.id==='string'&&p.id.length>0&&p.id.length<=100&&rigid(p.pose,true)&&Array.isArray(p.poly)&&p.poly.length>=3&&p.poly.length<=128&&
 p.poly.every(v=>Array.isArray(v)&&v.length===2&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<100));
}
export function assessNativeSurface(planes,pose,width,depth){
 if(!Array.isArray(planes)||!planes.length)return 'unknown';
 let matched=false;
 for(const p of planes.slice(0,16)){
  if(!validPlane(p))continue;
  const m=new THREE.Matrix4().fromArray(p.pose).invert().multiply(pose);
  const poly=p.poly.map(([x,z])=>({x,z}));
  const center=new THREE.Vector3().setFromMatrixPosition(m);
  if(Math.abs(center.y)>.04||!insidePolygon(center.x,center.z,poly))continue;
  matched=true;let fits=true;
  for(let i=0;i<=8&&fits;i++)for(let j=0;j<=8;j++){
   const v=new THREE.Vector3((i/8-.5)*width,0,(j/8-.5)*depth).applyMatrix4(m);
   if(Math.abs(v.y)>.045||!insidePolygon(v.x,v.z,poly,.005)){fits=false;break;}
  }
  if(fits)return 'fits';
 }
 return matched?'observed-incomplete':'unknown';
}
// Arrival age is a bound on client staleness, not measured camera-to-screen latency.
// Native timestamp gaps identify reordered/duplicated camera frames.
export function usableFrame(p,received,now,viewport){
 return !!p?.tracking&&Number.isFinite(received)&&now>=received&&now-received<=MAX_FRAME_AGE&&
 (!viewport||Math.abs((p.viewport[0]/p.viewport[1])/(viewport[0]/viewport[1])-1)<.025);
}
