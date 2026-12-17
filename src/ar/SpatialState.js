import * as THREE from 'three';
// The supplied transform maps the new native origin into the old coordinate
// system (WebXR reference-space reset). Its inverse maps old points to new.
export function resetTransform(matrix){
 if(!matrix||matrix.length!==16||!Array.from(matrix).every(Number.isFinite))return null;
 const m=new THREE.Matrix4().fromArray(matrix),e=m.elements;
 const x=new THREE.Vector3(e[0],e[1],e[2]),y=new THREE.Vector3(e[4],e[5],e[6]),z=new THREE.Vector3(e[8],e[9],e[10]);
 if(Math.abs(e[3])+Math.abs(e[7])+Math.abs(e[11])+Math.abs(e[15]-1)>1e-5||
  [x,y,z].some(v=>Math.abs(v.length()-1)>.001)||
  Math.max(Math.abs(x.dot(y)),Math.abs(x.dot(z)),Math.abs(y.dot(z)))>.001||
  Math.abs(m.determinant()-1)>.003||y.y<.995)return null;
 return m.invert();
}
export function spatialState({mode,active=false,scanning=false,invalidated=false,tracked=false,renderable=false,visible=false,partial=false,seen=false}){
 const status=invalidated?'INVALIDATED':scanning?'SCANNING':!active?'INITIALIZING':
 !tracked?(seen?'RELOCALIZING':'LIMITED_TRACKING'):!renderable?'LIMITED_TRACKING':
 !visible?'OFFSCREEN_TRACKING':partial?'PARTIAL_TRACKING':'TRACKING';
 return {mode,status,metric:mode==='xr'||mode==='arcore'||mode==='arkit',tracked:Boolean(tracked&&!invalidated),
   canSimulate:Boolean(active&&tracked&&renderable&&visible&&!invalidated&&!scanning)};
}
export function gameSpatialState(game){
 const x=game.xrWorld,l=game.tableLock,s=game.surfaceTracker;
 if(game.mode==='xr')return spatialState({mode:x?.native?x.platform:'xr',active:x?.placed,scanning:x?.status==='placing',invalidated:x?.invalidated,
  tracked:x?.worldReady,renderable:x?.worldReady,visible:x?.castleVisible,seen:x?.started});
 if(game.mode==='camera')return spatialState({mode:'camera',active:l?.active,scanning:game.gameState==='calibrating',
  tracked:l?.mapTracked,renderable:l?.projectionValid,visible:!!s?.trackingCenter&&game.gameState==='playing',
  partial:s?.points?.some(p=>p.x<0||p.x>1||p.y<0||p.y>1),seen:l?.everTracked});
 return spatialState({mode:'practice',active:true,tracked:true,renderable:true,visible:true});
}
