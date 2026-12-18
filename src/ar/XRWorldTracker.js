import * as THREE from 'three';
import { assessPlane, poseDelta, fitCornerArena } from './XRPlacement.js';
import { resetTransform } from './SpatialState.js';
import { rigid, perspective, MAX_FRAME_AGE } from './NativeFrame.js';

// Simulation units remain unchanged; the selected arena is 0.75 x 0.50 m.
// A hit test verifies a horizontal surface, not the identity or full extent
// of a real table. Never relocate a placed arena using subsequent hit tests.
export const XR_SCALE=.5;
export function horizontalPose(matrix) {
 if(!matrix||!rigid(Array.from(matrix)))return false;
 return matrix[5]>.94 && Math.abs(matrix[4])<.35 && Math.abs(matrix[6])<.35;
}
export function tablePoint(viewProjection,arena,x,y,width,height,bounds={width:1.5,height:1}){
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
 return [p.x,p.z].every(Number.isFinite)&&Math.abs(p.x)<=bounds.width*.75&&Math.abs(p.z)<=bounds.height*.75?p.setY(0):null;
}
export class XRWorldTracker {
 constructor(game,xr=globalThis.navigator?.xr){
  this.game=game;this.xr=xr;this.epoch=0;this.ready=false;
  this.session=null;this.pending=false;this.closing=false;
  this.arena=new THREE.Matrix4();this.lastCandidate=null;
  this.status='unsupported';this.streak=0;this.resetSpatialEvidence();
  this.planeStatus='unknown';this.anchorShift=null;this.anchorAngle=null;
  this.cornerMode=false;this.corners=[];this.scale=XR_SCALE;this.bounds={width:1.5,height:1};this.worldReady=false;this.castleVisible=false;
 }
 get busy(){return this.pending||this.closing||Boolean(this.session);}
 async supported(){
  try{return Boolean(await this.xr?.isSessionSupported('immersive-ar'));}catch{return false;}
 }
 async start(root,{corners=false}={}){
  if(this.busy||!this.xr)return false;
  const g=this.game,token=++this.epoch;
  this.resetSpatialEvidence();this.pending=true;this.status='requesting';this.cornerMode=corners;this.corners=[];this.cornerError='';this.resetCount=0;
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
   this.reference.addEventListener('reset',this.onReset=e=>this.handleReferenceReset(e));
   session.addEventListener('visibilitychange',this.onVisibility=()=>{if(session.visibilityState!=='visible')this.suspendEvidence();});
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
   this.cornerLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x8de9ad,depthTest:false}));
   this.cornerDots=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({color:0x8de9ad,size:.025,depthTest:false}));
   g.scene.add(this.cornerLine,this.cornerDots);this.updateScanMarkers();this.updateReticle();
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
 resetSpatialEvidence(){
  this.ready=this.worldReady=this.castleVisible=false;this.goodFrames=0;
  this.evidencePose=this.previousEvidencePose=null;this.evidenceSince=this.evidenceTime=null;
 }
 suspendEvidence(){
  this.resetSpatialEvidence();this.streak=0;this.placeRequested=false;this.lastCandidate=null;
  if(this.reticle)this.reticle.visible=false;
 }
 observePose(pose,time){
  if(!pose||!Number.isFinite(time)){this.resetSpatialEvidence();return false;}
  if(this.evidenceTime!==null&&time<=this.evidenceTime){this.resetSpatialEvidence();return false;}
  const step=this.previousEvidencePose?poseDelta(this.previousEvidencePose,pose):null;
  const window=this.evidencePose?poseDelta(this.evidencePose,pose):null;
  if(!step||!window||time-this.evidenceTime>MAX_FRAME_AGE||step.shift>.02||step.angle>2||window.shift>.02||window.angle>2){
   this.goodFrames=1;this.evidenceSince=time;this.evidencePose=pose.clone();
  }else this.goodFrames=Math.min(5,this.goodFrames+1);
  this.evidenceTime=time;this.previousEvidencePose=pose.clone();
  return this.goodFrames>=5&&time-this.evidenceSince>=120;
 }
 handleReferenceReset(event){
  this.suspendEvidence();
  this.placeRequested=false;this.lastCandidate=null;this.reticle&&(this.reticle.visible=false);
  if(this.invalidated)return false;
  const change=resetTransform(event?.transform?.matrix);
  if(!change){this.invalidated=true;return false;}
  // Only rebase data from the same live reference space; native anchor
  // offsets remain in anchor-local coordinates and must never be rebased.
  for(const key of ['pose','initialPose'])if(this[key])this[key].premultiply(change);
  for(const corner of this.corners)corner.applyMatrix4(change);
  this.updateScanMarkers();
  this.resetCount=(this.resetCount??0)+1;return true;
 }
 requestPlacement(){if(this.status==='placing'&&this.streak>=3)this.placeRequested=true;}
 updateReticle(){
  if(!this.reticle)return;
  const x=this.cornerMode?.025:.375,z=this.cornerMode?.025:.25;
  this.reticle.geometry.dispose();this.reticle.geometry=new THREE.BufferGeometry().setFromPoints([
   new THREE.Vector3(-x,.002,-z),new THREE.Vector3(x,.002,-z),
   new THREE.Vector3(x,.002,z),new THREE.Vector3(-x,.002,z)]);
 }
 updateScanMarkers(){
  for(const mesh of [this.cornerLine,this.cornerDots]){
   if(!mesh)continue;
   mesh.geometry.dispose();mesh.geometry=new THREE.BufferGeometry().setFromPoints(this.corners);
   mesh.visible=this.cornerMode&&this.corners.length>0&&!this.placed;
  }
 }
 toggleCornerMode(){
  if(this.status!=='placing')return;
  this.cornerMode=!this.cornerMode;this.corners=[];this.cornerError='';this.streak=0;this.lastCandidate=null;this.placeRequested=false;
  this.updateReticle();this.updateScanMarkers();
 }
 undoCorner(){
  if(this.status!=='placing'||!this.cornerMode)return;
  this.corners.pop();this.cornerError='';this.placeRequested=false;this.streak=0;this.lastCandidate=null;this.updateScanMarkers();
 }
 captureCorner(frame,result,matrix){
  const point=new THREE.Vector3(matrix[12],matrix[13],matrix[14]);
  this.placeRequested=false;this.streak=0;this.lastCandidate=null;
  if(this.corners.some(p=>p.distanceTo(point)<.12)){this.cornerError='Aynı köşe değil, sonraki köşeyi göster.';return;}
  if(this.corners.length&&Math.abs(point.y-this.corners[0].y)>.045){this.cornerError='Aynı yatay yüzeydeki köşeyi göster.';return;}
  const next=[...this.corners,point];
  if(next.length===4){
   const rect=fitCornerArena(next);
   if(!rect){this.cornerError='Dört köşe geçerli bir dikdörtgen oluşturmuyor. Son köşeyi yeniden seç.';return;}
   const measured=assessPlane(frame,this.reference,rect.pose,rect.width/2,rect.depth/2);
   this.planeStatus=measured==='fits'?'fits':measured==='too-small'?'observed-incomplete':'corners-only';
   if(measured==='too-small'){this.cornerError='Algılanan düzlem seçilen alanı kapsamıyor. Son köşeyi yeniden seç.';return;}
   this.corners=next;this.place(result,matrix,rect);return;
  }
  this.corners=next;this.cornerError='';this.updateScanMarkers();
 }
 place(result,matrix,rect=null){
  const token=this.epoch;
  this.placed=true;this.placeRequested=false;this.status='reference-space';
  const hitPose=new THREE.Matrix4().fromArray(matrix);
  this.pose=rect?.pose.clone()??hitPose.clone();
  this.anchorOffset=hitPose.clone().invert().multiply(this.pose);
  this.initialPose=this.pose.clone();this.scale=rect?.scale??XR_SCALE;this.bounds=rect?.bounds??{width:1.5,height:1};
  this.physicalSize=rect?{width:rect.width,depth:rect.depth}:{width:.75,depth:.5};
  if(rect&&this.game.surfaceTracker){this.game.surfaceTracker.tableBounds={...this.bounds};this.game.physicsWorld?.resizeTable?.();}
  this.updateScanMarkers();
  this.reticle.visible=false;this.hitSource?.cancel();this.hitSource=null;
  // createAnchor must be invoked in the live XR frame. The local pose remains
  // a separate, explicitly labelled fallback when anchors are not available.
  if(typeof result.createAnchor==='function'){
   try{Promise.resolve(result.createAnchor()).then(anchor=>{
    if(token!==this.epoch||!this.session){anchor.delete();return;}
    this.anchor=anchor;this.status='anchor';this.resetSpatialEvidence();
   }).catch(()=>{});}catch{}
  }
  this.resetSpatialEvidence();
 }
 frame(time,frame){
  const g=this.game;
  if(!this.session||!frame||frame.session!==this.session)return;
  let viewer=null;
  try{viewer=frame.getViewerPose(this.reference);}catch{}
  const visible=this.session.visibilityState==='visible'&&!globalThis.document?.hidden;
  const candidate=visible&&!viewer?.emulatedPosition?viewer?.views?.[0]:null;
  const view=candidate&&rigid(Array.from(candidate.transform?.inverse?.matrix??[]))&&perspective(Array.from(candidate.projectionMatrix??[]))?candidate:null;
  this.viewProjection=view?new THREE.Matrix4().fromArray(view.projectionMatrix)
   .multiply(new THREE.Matrix4().fromArray(view.transform.inverse.matrix)):null;
  if(!this.placed){
   if(this.invalidated){g.xrStatus('XR referansı değişti. Menüden yeniden başlat.',false);g.renderer.render(g.scene,g.camera);return;}
   let hit=null,m=null;
   try{hit=view&&this.hitSource?frame.getHitTestResults(this.hitSource)[0]:null;m=hit?.getPose(this.reference)?.transform.matrix;}catch{}
   if(horizontalPose(m)){
    const candidate=new THREE.Matrix4().fromArray(m);
    this.planeStatus=this.cornerMode?'corner-hit':assessPlane(frame,this.reference,candidate);
    const delta=this.lastCandidate?poseDelta(this.lastCandidate,candidate):null;
    const stable=delta&&delta.shift<.025&&delta.angle<8;
    if(!stable||this.planeStatus==='too-small')this.placeRequested=false;
    this.streak=this.planeStatus==='too-small'?0:stable?Math.min(3,this.streak+1):1;
    this.lastCandidate=candidate;
    candidate.decompose(this.reticle.position,this.reticle.quaternion,this.reticle.scale);
    this.reticle.material.color.setHex(this.planeStatus==='too-small'?0xff6666:this.planeStatus==='fits'?0x8de9ad:0xffca70);
    this.reticle.visible=true;
    if(this.placeRequested&&this.streak>=3){if(this.cornerMode)this.captureCorner(frame,hit,m);else this.place(hit,m);}
   }else{this.streak=0;this.lastCandidate=null;this.placeRequested=false;this.reticle.visible=false;this.planeStatus='unknown';}
   if(this.cornerMode&&!this.placed)g.xrStatus((this.cornerError?this.cornerError+' ':'')+(this.corners.length+1)+'/4 · '+['Uzak sol','Uzak sağ','Yakın sağ','Yakın sol'][this.corners.length]+' köşeyi işaretçiye getir.',this.streak>=3);
   else g.xrStatus(this.planeStatus==='too-small'?'Algılanan yüzey küçük. Daha geniş alan seç.':
    this.streak>=3?(this.planeStatus==='fits'?'Alan uygun: yerleştirmeyi onayla.':'75 × 50 cm alanı doğrula ve onayla.'):
    'Telefonu yatay masaya doğru tut.',this.streak>=3);
   if(!this.placed){g.renderer.render(g.scene,g.camera);return;}
  }
  if(this.anchor){
   let pose=null;
   try{pose=frame.getPose(this.anchor.anchorSpace,this.reference);}catch{}
   this.pose=pose&&!pose.emulatedPosition&&horizontalPose(pose.transform.matrix)?new THREE.Matrix4().fromArray(pose.transform.matrix).multiply(this.anchorOffset):null;
   const delta=this.pose&&this.initialPose?poseDelta(this.initialPose,this.pose):null;
   this.anchorShift=delta?.shift??null;this.anchorAngle=delta?.angle??null;
   this.anchorJump=Boolean(delta&&(delta.shift>.08||delta.angle>15));
   if(this.anchorJump)this.pose=null;
  }
  const good=Boolean(view&&this.pose&&!this.invalidated);
  this.castleVisible=false;
  if(good){
   this.arena.copy(this.pose).scale(new THREE.Vector3(this.scale,this.scale,this.scale));
   const clip=new THREE.Vector3(0,.14,0).applyMatrix4(this.arena).applyMatrix4(this.viewProjection);
   this.castleVisible=[clip.x,clip.y,clip.z].every(Number.isFinite)&&Math.abs(clip.x)<1.05&&Math.abs(clip.y)<1.05&&clip.z>-1&&clip.z<1;
  }
  const visibleCastle=this.castleVisible;
  this.worldReady=this.observePose(good?this.pose:null,time);
  this.castleVisible=this.worldReady&&visibleCastle;this.ready=this.worldReady&&this.castleVisible;
  g.scene.visible=this.worldReady;
  if(this.worldReady){
   this.arena.decompose(g.scene.position,g.scene.quaternion,g.scene.scale);
   g.scene.updateMatrixWorld(true);
  }
  if(this.ready){
   if(!this.started){this.started=true;g.surfaceTracker.isCalibrated=true;g.startGame(true);}
   else if(g.gameState==='xr-lost')g.resume(true);
   g.xrStatus('',false);
   if(g.gameState==='playing')g.simulate(time);
  }else{
   if(g.gameState==='playing'){g.inputManager.reset();g.audioManager.pauseAll();g.gameState='xr-lost';}
   g.xrStatus(this.invalidated?'XR referansı değişti. Menüden yeniden yerleştir.':
    this.anchorJump?'Sabitleme konumu değişti. Takip düzelene kadar oyun bekliyor.':this.worldReady?'Dünya takibi sürüyor. Kaleyi kadraja al.':'Takip bekleniyor. Aynı masaya ve kaleye dön.',false);
  }
  g.diagnostics.frame(time);
  // Draw even while paused so the compositor receives a frame, but do not
  // advance any simulation clock while tracking is unavailable.
  g.renderer.render(g.scene,g.camera);
 }
 screenPoint(x,y,w,h){return this.ready?tablePoint(this.viewProjection,this.arena,x,y,w,h,this.bounds):null;}
 release(){
  ++this.epoch;
  const g=this.game,session=this.session;
  this.hitSource?.cancel();this.hitSource=null;
  this.anchor?.delete();this.anchor=null;
  this.reference?.removeEventListener('reset',this.onReset);
  session?.removeEventListener('visibilitychange',this.onVisibility);
  session?.removeEventListener('end',this.onEnd);
  this.session=null;this.reference=null;this.viewer=null;
  for(const key of ['reticle','cornerLine','cornerDots']){const mesh=this[key];if(mesh){g.scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();this[key]=null;}}
  if(this.physicalSize&&g.surfaceTracker){g.surfaceTracker.tableBounds={width:1.5,height:1};g.physicsWorld?.resizeTable?.();}
  g.renderer.setAnimationLoop(null);
  if(this.cameraSnapshot){g.camera.copy(this.cameraSnapshot);g.camera.updateMatrixWorld(true);this.cameraSnapshot=null;}
  g.scene.visible=true;g.scene.position.set(0,0,0);g.scene.quaternion.identity();g.scene.scale.setScalar(1);g.scene.updateMatrixWorld(true);
  this.ready=this.placed=this.started=this.invalidated=this.placeRequested=false;
  this.resetSpatialEvidence();this.streak=0;this.lastCandidate=this.pose=this.initialPose=this.viewProjection=null;this.status='ended';
  this.planeStatus='unknown';this.anchorShift=this.anchorAngle=null;this.anchorJump=false;this.anchorOffset=null;
  this.worldReady=this.castleVisible=false;this.corners=[];this.cornerError='';this.scale=XR_SCALE;this.bounds={width:1.5,height:1};this.physicalSize=null;
 }
 async stop(){
  if(!this.session){if(this.pending)++this.epoch;return;}
  const session=this.session;this.closing=true;
  this.release();
  try{await session.end();}catch{}finally{this.closing=false;this.game.renderer.xr.enabled=false;}
 }
}
