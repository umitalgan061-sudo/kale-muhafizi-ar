import * as THREE from 'three';
import { assessPlane, poseDelta } from './XRPlacement.js';

// Simulation units remain unchanged; the selected arena is 0.75 x 0.50 m.
// A hit test verifies a horizontal surface, not the identity or full extent
// of a real table. Never relocate a placed arena using subsequent hit tests.
export const XR_SCALE=.5;
export function horizontalPose(matrix) {
 if(!matrix||matrix.length!==16||!Array.from(matrix).every(Number.isFinite))return false;
 return matrix[5]>.94 && Math.abs(matrix[4])<.35 && Math.abs(matrix[6])<.35;
}
export function tablePoint(viewProjection,arena,x,y,width,height){
 if(!viewProjection||!arena||!width||!height)return null;
 const inverse=new THREE.Matrix4().multiplyMatrices(viewProjection,arena);
 if(Math.abs(inverse.determinant())<1e-12)return null;
 inverse.invert();
 const a=new THREE.Vector3(2*x/width-1,1-2*y/height,-1).applyMatrix4(inverse);
 const b=new THREE.Vector3(2*x/width-1,1-2*y/height,1).applyMatrix4(inverse);
 const dy=b.y-a.y;
 if(Math.abs(dy)<1e-8)return null;
 const t=-a.y/dy;
 if(t<0||t>1)return null;
 const p=a.lerp(b,t);
 return [p.x,p.z].every(Number.isFinite)&&Math.abs(p.x)<=1.125&&Math.abs(p.z)<=.75?p.setY(0):null;
}
export class XRWorldTracker {
 constructor(game,xr=globalThis.navigator?.xr){
  this.game=game;this.xr=xr;this.epoch=0;this.ready=false;
  this.session=null;this.pending=false;this.closing=false;
  this.arena=new THREE.Matrix4();this.lastCandidate=null;
  this.status='unsupported';this.streak=0;this.goodFrames=0;
  this.planeStatus='unknown';this.anchorShift=null;this.anchorAngle=null;
 }
 get busy(){return this.pending||this.closing||Boolean(this.session);}
 async supported(){
  try{return Boolean(await this.xr?.isSessionSupported('immersive-ar'));}catch{return false;}
 }
 async start(root){
  if(this.busy||!this.xr)return false;
  const g=this.game,token=++this.epoch;
  this.pending=true;this.status='requesting';
  let session;
  try{
   // DOM overlay is required because the existing HUD, upgrades and touch
   // input must remain usable. No simultaneous getUserMedia stream.
   session=await this.xr.requestSession('immersive-ar',{
    requiredFeatures:['local','hit-test','dom-overlay'],
    optionalFeatures:['anchors','plane-detection'],domOverlay:{root}
   });
   if(token!==this.epoch){await session.end();return false;}
   this.session=session;
   this.reference=await session.requestReferenceSpace('local');
   this.viewer=await session.requestReferenceSpace('viewer');
   this.hitSource=await session.requestHitTestSource({space:this.viewer});
   if(token!==this.epoch)throw Error('XR cancelled');
   this.reference.addEventListener('reset',this.onReset=()=>{this.invalidated=true;this.ready=false;});
   session.addEventListener('visibilitychange',this.onVisibility=()=>{if(session.visibilityState!=='visible')this.goodFrames=0;});
   this.cameraSnapshot=g.camera.clone();
   g.renderer.xr.enabled=true;
   g.renderer.xr.setReferenceSpaceType('local');
   // Set one reference space for both rendering and pose calculations.
   await g.renderer.xr.setSession(session);
   if(token!==this.epoch)throw Error('XR cancelled');
   g.renderer.xr.setReferenceSpace(this.reference);
   session.addEventListener('end',this.onEnd=()=>{if(this.session===session){this.release();g.xrEnded();}},{once:true});
   this.reticle=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-.375,.002,-.25),new THREE.Vector3(.375,.002,-.25),
    new THREE.Vector3(.375,.002,.25),new THREE.Vector3(-.375,.002,.25)
   ]),new THREE.LineBasicMaterial({color:0x8de9ad}));
   this.reticle.visible=false;g.scene.add(this.reticle);
   g.scene.position.set(0,0,0);g.scene.quaternion.identity();g.scene.scale.setScalar(1);
   g.scene.updateMatrixWorld(true);
   this.status='placing';g.gameState='xr-placing';
   cancelAnimationFrame(g.raf);g.raf=null;
   g.renderer.setAnimationLoop((time,frame)=>this.frame(time,frame));
   return true;
  }catch(error){
   this.error=String(error?.message??error);
   if(this.session===session)this.release();
   if(session)try{await session.end();}catch{}
   if((token===this.epoch||!this.session)&&g.renderer?.xr)g.renderer.xr.enabled=false;
   return false;
  }finally{this.pending=false;}
 }
 requestPlacement(){if(this.status==='placing'&&this.streak>=3)this.placeRequested=true;}
 place(result,matrix){
  const token=this.epoch;
  this.placed=true;this.placeRequested=false;this.status='reference-space';
  this.pose=new THREE.Matrix4().fromArray(matrix);
  this.initialPose=this.pose.clone();
  this.reticle.visible=false;this.hitSource?.cancel();this.hitSource=null;
  // createAnchor must be invoked in the live XR frame. The local pose remains
  // a separate, explicitly labelled fallback when anchors are not available.
  if(typeof result.createAnchor==='function'){
   try{Promise.resolve(result.createAnchor()).then(anchor=>{
    if(token!==this.epoch||!this.session){anchor.delete();return;}
    this.anchor=anchor;this.status='anchor';
   }).catch(()=>{});}catch{}
  }
  this.goodFrames=0;
 }
 frame(time,frame){
  const g=this.game;
  if(!this.session||!frame||frame.session!==this.session)return;
  let viewer=null;
  try{viewer=frame.getViewerPose(this.reference);}catch{}
  const visible=this.session.visibilityState==='visible';
  const view=visible&&!viewer?.emulatedPosition?viewer?.views?.[0]:null;
  this.viewProjection=view?new THREE.Matrix4().fromArray(view.projectionMatrix)
   .multiply(new THREE.Matrix4().fromArray(view.transform.inverse.matrix)):null;
  if(!this.placed){
   let hit=null,m=null;
   try{hit=view&&this.hitSource?frame.getHitTestResults(this.hitSource)[0]:null;m=hit?.getPose(this.reference)?.transform.matrix;}catch{}
   if(horizontalPose(m)){
    const candidate=new THREE.Matrix4().fromArray(m);
    this.planeStatus=assessPlane(frame,this.reference,candidate);
    const delta=this.lastCandidate?poseDelta(this.lastCandidate,candidate):null;
    const stable=delta&&delta.shift<.025&&delta.angle<8;
    if(!stable||this.planeStatus==='too-small')this.placeRequested=false;
    this.streak=this.planeStatus==='too-small'?0:stable?Math.min(3,this.streak+1):1;
    this.lastCandidate=candidate;
    candidate.decompose(this.reticle.position,this.reticle.quaternion,this.reticle.scale);
    this.reticle.material.color.setHex(this.planeStatus==='too-small'?0xff6666:this.planeStatus==='fits'?0x8de9ad:0xffca70);
    this.reticle.visible=true;
    if(this.placeRequested&&this.streak>=3)this.place(hit,m);
   }else{this.streak=0;this.lastCandidate=null;this.placeRequested=false;this.reticle.visible=false;this.planeStatus='unknown';}
   g.xrStatus(this.planeStatus==='too-small'?'Algılanan yüzey küçük. Daha geniş alan seç.':
    this.streak>=3?(this.planeStatus==='fits'?'Alan uygun: yerleştirmeyi onayla.':'75 × 50 cm alanı doğrula ve onayla.'):
    'Telefonu yatay masaya doğru tut.',this.streak>=3);
   if(!this.placed){g.renderer.render(g.scene,g.camera);return;}
  }
  if(this.anchor){
   let pose=null;
   try{pose=frame.getPose(this.anchor.anchorSpace,this.reference);}catch{}
   this.pose=pose&&!pose.emulatedPosition&&horizontalPose(pose.transform.matrix)?new THREE.Matrix4().fromArray(pose.transform.matrix):null;
   const delta=this.pose&&this.initialPose?poseDelta(this.initialPose,this.pose):null;
   this.anchorShift=delta?.shift??null;this.anchorAngle=delta?.angle??null;
   this.anchorJump=Boolean(delta&&(delta.shift>.08||delta.angle>15));
   if(this.anchorJump)this.pose=null;
  }
  let good=Boolean(view&&this.pose&&!this.invalidated);
  if(good){
   this.arena.copy(this.pose).scale(new THREE.Vector3(XR_SCALE,XR_SCALE,XR_SCALE));
   const clip=new THREE.Vector3(0,.14,0).applyMatrix4(this.arena).applyMatrix4(this.viewProjection);
   good=[clip.x,clip.y,clip.z].every(Number.isFinite)&&Math.abs(clip.x)<1.05&&Math.abs(clip.y)<1.05&&clip.z>-1&&clip.z<1;
  }
  this.goodFrames=good?Math.min(2,this.goodFrames+1):0;
  this.ready=this.goodFrames>=2;
  g.scene.visible=this.ready;
  if(this.ready){
   this.arena.decompose(g.scene.position,g.scene.quaternion,g.scene.scale);
   g.scene.updateMatrixWorld(true);
   if(!this.started){this.started=true;g.surfaceTracker.isCalibrated=true;g.startGame(true);}
   else if(g.gameState==='xr-lost')g.resume(true);
   g.xrStatus('',false);
   if(g.gameState==='playing')g.simulate(time);
  }else{
   if(g.gameState==='playing'){g.inputManager.reset();g.audioManager.pauseAll();g.gameState='xr-lost';}
   g.xrStatus(this.invalidated?'XR referansı değişti. Menüden yeniden yerleştir.':
    this.anchorJump?'Sabitleme konumu değişti. Takip düzelene kadar oyun bekliyor.':'Takip bekleniyor. Aynı masaya ve kaleye dön.',false);
  }
  g.diagnostics.frame(time);
  // Draw even while paused so the compositor receives a frame, but do not
  // advance any simulation clock while tracking is unavailable.
  g.renderer.render(g.scene,g.camera);
 }
 screenPoint(x,y,w,h){return this.ready?tablePoint(this.viewProjection,this.arena,x,y,w,h):null;}
 release(){
  ++this.epoch;
  const g=this.game,session=this.session;
  this.hitSource?.cancel();this.hitSource=null;
  this.anchor?.delete();this.anchor=null;
  this.reference?.removeEventListener('reset',this.onReset);
  session?.removeEventListener('visibilitychange',this.onVisibility);
  session?.removeEventListener('end',this.onEnd);
  this.session=null;this.reference=null;this.viewer=null;
  if(this.reticle){g.scene.remove(this.reticle);this.reticle.geometry.dispose();this.reticle.material.dispose();this.reticle=null;}
  g.renderer.setAnimationLoop(null);
  if(this.cameraSnapshot){g.camera.copy(this.cameraSnapshot);g.camera.updateMatrixWorld(true);this.cameraSnapshot=null;}
  g.scene.visible=true;g.scene.position.set(0,0,0);g.scene.quaternion.identity();g.scene.scale.setScalar(1);g.scene.updateMatrixWorld(true);
  this.ready=this.placed=this.started=this.invalidated=this.placeRequested=false;
  this.streak=this.goodFrames=0;this.lastCandidate=this.pose=this.initialPose=this.viewProjection=null;this.status='ended';
  this.planeStatus='unknown';this.anchorShift=this.anchorAngle=null;this.anchorJump=false;
 }
 async stop(){
  if(!this.session){if(this.pending)++this.epoch;return;}
  const session=this.session;this.closing=true;
  this.release();
  try{await session.end();}catch{}finally{this.closing=false;this.game.renderer.xr.enabled=false;}
 }
}
