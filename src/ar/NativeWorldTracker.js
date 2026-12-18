import * as THREE from 'three';
import {fitCornerArena,poseDelta} from './XRPlacement.js';
import {tablePoint} from './XRWorldTracker.js';
import {validProfileGeometry} from './SpatialProfiles.js';
import {NativeDepth,validDepth} from './NativeDepth.js';
import {rigid,perspective,validPlane,assessNativeSurface,usableFrame,MAX_FRAME_AGE} from './NativeFrame.js';
export function validNativeFrame(p,token,seq,lastTimestamp=-1){
 return p&&p.token===token&&p.version===1&&Number.isSafeInteger(p.seq)&&p.seq>seq&&typeof p.tracking==='boolean'&&
 Number.isFinite(p.timestamp)&&p.timestamp>lastTimestamp&&Array.isArray(p.viewport)&&p.viewport.length===2&&p.viewport.every(v=>Number.isFinite(v)&&v>0&&v<=16384)&&
 (!p.tracking||(rigid(p.view)&&perspective(p.projection)))&&
 (p.hit==null||(Array.isArray(p.hit)&&p.hit.length===3&&p.hit.every(v=>Number.isFinite(v)&&Math.abs(v)<100)))&&
 (p.anchor==null||rigid(p.anchor,true))&&(p.planes==null||(Array.isArray(p.planes)&&p.planes.length<=16&&p.planes.every(validPlane)));
}
// The host is a locally bundled Android app. No invented XRSession: frames,
// camera background, plane hits and anchors come from the ARCore Session.
export class NativeWorldTracker{
 constructor(game,host=globalThis.KaleNative){
  this.game=game;this.host=host;this.native=true;this.platform=host?.platform==='arkit'?'arkit':'arcore';this.label=this.platform==='arkit'?'ARKit':'ARCore';this.token=0;this.camera=new THREE.Camera();
  this.arena=new THREE.Matrix4();this.bounds={width:1.5,height:1};this.corners=[];
  this.status='ended';this.cornerMode=true;this.busy=false;this.depth=new NativeDepth();
 }
 async supported(){return typeof this.host?.start==='function';}
 async start(){
  if(this.busy||!await this.supported())return false;
  this.busy=true;this.token++;this.seq=-1;this.lastTimestamp=-1;this.packet=null;this.planes=[];this.frameAges=[];this.received=-Infinity;this.streak=0;this.renderedSeq=-1;this.resetAnchorEvidence();
  this.ready=this.worldReady=this.castleVisible=this.placed=this.started=this.invalidated=false;
  this.depthEnabled=false;this.depthSupported=false;this.depth.disable();this.depth.lastSeq=-1;this.restoringMap=false;this.cornerMode=true;this.corners=[];this.status='placing';this.planeStatus='unknown';this.message='';
  const g=this.game;g.gameState='xr-placing';g.scene.visible=true;g.sizeCanvas();
  this.markers=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({color:0x8de9ad,size:.025,depthTest:false}));
  this.reticle=new THREE.Mesh(new THREE.RingGeometry(.017,.025,24),new THREE.MeshBasicMaterial({color:0xf0c66b,side:THREE.DoubleSide,depthTest:false}));
  this.reticle.rotation.x=-Math.PI/2;this.reticle.visible=false;g.scene.add(this.markers,this.reticle);
  try{this.host.start(this.token);return true;}catch{this.release();return false;}
 }
 // A reset invalidates evidence and interaction immediately; only new frames may recover it.
 resetAnchorEvidence(){
  this.goodFrames=0;this.anchorStableSince=null;this.previousAnchorPose=null;
  this.anchorWindowPose=null;this.anchorEvidenceTime=null;
  this.worldReady=this.castleVisible=this.ready=false;
 }
 suspendEvidence(){
  this.packet=null;this.received=-Infinity;this.resetAnchorEvidence();
  this.streak=0;this.previousHit=null;this.requested=false;this.depth.disable();
 }
 receive(p,now=performance.now()){
  if(!this.busy||p?.token!==this.token)return false;
  if(p.error){this.message=String(p.error).slice(0,180);this.invalidated=true;this.suspendEvidence();return true;}
  if(globalThis.document?.hidden){this.suspendEvidence();return false;}
  if(!Number.isFinite(now)||now<this.received||!validNativeFrame(p,this.token,this.seq,this.lastTimestamp??-1)){this.suspendEvidence();return false;}
  // Sensor and receipt clocks have distinct origins. Compare only intervals within each clock.
  if(now-this.received>MAX_FRAME_AGE||p.timestamp-this.lastTimestamp>MAX_FRAME_AGE||!p.tracking||(this.placed&&!p.anchor))this.resetAnchorEvidence();
  this.packet=p;this.seq=p.seq;this.lastTimestamp=p.timestamp;this.received=now;if(p.planes)this.planes=p.planes;
  this.depthSupported=p.depthSupported===true;if(p.depth&&!validDepth(p.depth,p.timestamp))delete p.depth;
  if(this.platform==='arkit'&&!this.placed&&p.mapState==='relocalizing'){
   this.restoringMap=true;this.corners=[];this.mark();this.requested=false;this.streak=0;
  }
  if(this.platform==='arkit'&&this.restoringMap&&!this.placed&&p.mapState==='restored'&&p.tracking&&p.anchor&&validProfileGeometry(p.profile)){
   const {width,depth,scale}=p.profile;
   this.initialPose=new THREE.Matrix4().fromArray(p.anchor);this.physicalSize={width,depth};this.scale=scale;
   this.bounds={width:width/scale,height:depth/scale};this.game.surfaceTracker.tableBounds={...this.bounds};this.game.physicsWorld.resizeTable();
   this.placed=true;this.restoringMap=false;this.status='anchor-pending';this.resetAnchorEvidence();this.mark();this.reticle.visible=false;
  }
  return true;
 }
 toggleDepth(){if(!this.depthSupported||!this.busy)return false;this.depthEnabled=!this.depthEnabled;this.host.setDepth?.(this.token,this.depthEnabled);if(!this.depthEnabled)this.depth.disable();return this.depthEnabled;}
 saveProfile(){if(this.platform==='arkit'&&this.ready&&this.placed){const {width,depth}=this.physicalSize;this.host.saveProfile?.(this.token,JSON.stringify({version:1,width,depth,scale:this.scale}));}}
 manageProfiles(){if(this.platform==='arkit'&&this.busy&&!this.placed&&!this.restoringMap)this.host.manageProfiles?.(this.token);}
 requestPlacement(){if(!this.restoringMap&&this.status==='placing'&&this.streak>=3)this.requested=true;}
 toggleCornerMode(){if(this.status!=='placing'||this.restoringMap)return;this.cornerMode=!this.cornerMode;this.corners=[];this.mark();this.requested=false;this.streak=0;}
 undoCorner(){if(this.status!=='placing'||this.restoringMap)return;this.corners.pop();this.mark();this.requested=false;this.streak=0;}
 mark(){if(!this.markers)return;this.markers.geometry.dispose();this.markers.geometry=new THREE.BufferGeometry().setFromPoints(this.corners);this.markers.visible=!this.placed;}
 select(point){
  this.requested=false;this.streak=0;
  if(this.corners.some(p=>p.distanceTo(point)<.12)||this.corners.some(p=>Math.abs(p.y-point.y)>.045)){this.message='Aynı düzlemde yeni bir köşe seç.';return;}
  let rect=null;
  if(this.cornerMode){
   const next=[...this.corners,point];
   if(next.length<4){this.corners=next;this.message='';this.mark();return;}
   rect=fitCornerArena(next);if(!rect){this.message='Dört köşe uygun bir dikdörtgen oluşturmuyor.';return;}
   this.corners=next;
  }else{
   // Native quick placement uses a horizontal hit; no claim of full coverage.
   rect={pose:new THREE.Matrix4().makeTranslation(point.x,point.y,point.z),width:.75,depth:.5,scale:.5,bounds:{width:1.5,height:1}};
  }
  const evidence=assessNativeSurface(this.planes,rect.pose,rect.width,rect.depth);
  if(evidence==='observed-incomplete'){this.message='Algılanan düzlem seçilen alanı kapsamıyor. Yüzeyi daha fazla tara.';if(this.cornerMode)this.corners.pop();this.mark();return;}
  this.placed=true;this.resetAnchorEvidence();this.status='anchor-pending';this.planeStatus=evidence==='fits'?'fits':'corners-only';this.physicalSize={width:rect.width,depth:rect.depth};
  this.bounds=rect.bounds;this.scale=rect.scale;this.initialPose=rect.pose.clone();this.reticle.visible=false;this.mark();
  this.game.surfaceTracker.tableBounds={...rect.bounds};this.game.physicsWorld.resizeTable();
  const pos=new THREE.Vector3().setFromMatrixPosition(rect.pose),q=new THREE.Quaternion().setFromRotationMatrix(rect.pose);
  try{this.host.anchor(this.token,JSON.stringify([...pos.toArray(),...q.toArray()]));}
  catch{this.invalidated=true;this.message=this.label+' anchor oluşturulamadı.';}
 }
 tick(t){
  const g=this.game,p=this.packet,fresh=this.busy&&!this.invalidated&&usableFrame(p,this.received,t,[innerWidth,innerHeight]);
  const newFrame=fresh&&this.renderedSeq!==p.seq;
  if(newFrame){this.renderedSeq=p.seq;this.frameAges.push(t-this.received);if(this.frameAges.length>120)this.frameAges.shift();}
  if(fresh){
   const view=new THREE.Matrix4().fromArray(p.view),projection=new THREE.Matrix4().fromArray(p.projection);
   this.viewProjection=projection.clone().multiply(view);
   this.camera.matrixAutoUpdate=false;this.camera.matrix.copy(view).invert();this.camera.matrixWorld.copy(this.camera.matrix);
   this.camera.matrixWorldInverse.copy(view);this.camera.projectionMatrix.copy(projection);this.camera.projectionMatrixInverse.copy(projection).invert();
  }
  if(!this.placed){
   const hit=fresh&&!this.restoringMap&&p.hit?new THREE.Vector3(...p.hit):null;
   if(!hit){this.streak=0;this.previousHit=null;this.requested=false;}else if(newFrame){
    if(this.previousHit&&hit.distanceTo(this.previousHit)<.025)this.streak=Math.min(3,this.streak+1);
    else{this.streak=1;this.requested=false;}
    this.previousHit=hit;
   }
   this.reticle.visible=!!hit;if(hit)this.reticle.position.copy(hit);
   if(this.requested&&this.streak>=3&&hit&&newFrame)this.select(hit);
   g.xrStatus(this.invalidated?this.message||this.label+' oturumu geçersiz. Menüye dön.':
    this.restoringMap?'Kayıtlı ortam yeniden tanınıyor. Önceki masaya dön.':this.placed?'Fiziksel anchor doğrulanıyor…':(this.message?this.message+' ':'')+(this.cornerMode?(this.corners.length+1)+'/4 · '+['Uzak sol','Uzak sağ','Yakın sağ','Yakın sol'][this.corners.length]+' köşeyi hedefle.':'Yatay yüzeyi hedefle.'),this.streak>=3);
   g.scene.visible=!!fresh;g.renderer.render(g.scene,this.camera);return;
  }
  let pose=fresh&&p.anchor?new THREE.Matrix4().fromArray(p.anchor):null;
  const delta=pose?poseDelta(this.initialPose,pose):null;
  this.anchorShift=delta?.shift??null;this.anchorAngle=delta?.angle??null;
  this.anchorJump=!!delta&&(delta.shift>.08||delta.angle>15);
  if(this.anchorJump)pose=null;
  if(pose){
   if(newFrame){
    const step=this.previousAnchorPose?poseDelta(this.previousAnchorPose,pose):null;
    const windowDelta=this.anchorWindowPose?poseDelta(this.anchorWindowPose,pose):null;
    if(this.received-this.anchorEvidenceTime>MAX_FRAME_AGE||!step||!windowDelta||step.shift>.02||step.angle>2||windowDelta.shift>.02||windowDelta.angle>2){this.goodFrames=1;this.anchorStableSince=this.received;this.anchorWindowPose=pose.clone();}
    else this.goodFrames=Math.min(5,this.goodFrames+1);
    this.anchorEvidenceTime=this.received;
    this.previousAnchorPose=pose.clone();
   }
   this.status='anchor';this.arena.copy(pose).scale(new THREE.Vector3(this.scale,this.scale,this.scale));
  }else{this.resetAnchorEvidence();}
  this.worldReady=!!pose&&this.goodFrames>=5&&this.anchorStableSince!==null&&this.anchorEvidenceTime-this.anchorStableSince>=120;
  if(pose&&p.planes)this.planeStatus=assessNativeSurface(p.planes,pose,this.physicalSize.width,this.physicalSize.depth);
  this.castleVisible=false;
  if(this.worldReady){
   const clip=new THREE.Vector3(0,.14,0).applyMatrix4(this.arena).applyMatrix4(this.viewProjection);
   this.castleVisible=[clip.x,clip.y,clip.z].every(Number.isFinite)&&Math.abs(clip.x)<1.05&&Math.abs(clip.y)<1.05&&Math.abs(clip.z)<1;
   this.arena.decompose(g.scene.position,g.scene.quaternion,g.scene.scale);g.scene.updateMatrixWorld(true);
  }
  this.ready=this.worldReady&&this.castleVisible;g.scene.visible=this.worldReady;
  if(this.ready){
   if(!this.started){this.started=true;g.surfaceTracker.isCalibrated=true;g.startGame(true);}
   else if(g.gameState==='xr-lost')g.resume(true);
   g.xrStatus('',false);if(g.gameState==='playing')g.simulate(t);
  }else{
   if(g.gameState==='playing'){g.inputManager.reset();g.audioManager.pauseAll();g.gameState='xr-lost';}
   g.xrStatus(this.message|| (this.worldReady?'Dünya takibi sürüyor. Kaleyi kadraja al.':this.label+' konumu doğrulanıyor…'),false);
  }
  this.depth.update(g.scene,g.renderer,p,this.depthEnabled&&fresh&&this.worldReady);
  g.renderer.render(g.scene,this.camera);
 }
 screenPoint(x,y,w,h){return this.ready?tablePoint(this.viewProjection,this.arena,x,y,w,h,this.bounds):null;}
 release(){
  const g=this.game;
  this.depth.disable();this.depthEnabled=false;
  for(const key of ['reticle','markers']){const mesh=this[key];if(mesh){g.scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();this[key]=null;}}
  g.scene.visible=true;g.scene.position.set(0,0,0);g.scene.quaternion.identity();g.scene.scale.setScalar(1);
  g.surfaceTracker.tableBounds={width:1.5,height:1};g.physicsWorld.resizeTable();
  this.resetAnchorEvidence();this.busy=this.placed=false;this.status='ended';this.packet=null;this.physicalSize=null;this.restoringMap=false;this.requested=false;this.previousHit=null;this.renderedSeq=-1;
 }
 async stop(){if(!this.busy)return;const token=this.token;this.release();try{this.host.stop(token);}catch{}}
}
