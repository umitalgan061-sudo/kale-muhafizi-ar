import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {XRWorldTracker,XR_SCALE,horizontalPose,tablePoint} from './XRWorldTracker.js';
test('horizontal XR surface accepts upward normal and rejects walls, malformed poses',()=>{
 assert.equal(horizontalPose(new THREE.Matrix4().elements),true);
 assert.equal(horizontalPose(new THREE.Matrix4().makeRotationX(Math.PI/2).elements),false);
 assert.equal(horizontalPose([NaN]),false);
 assert.equal(XR_SCALE,.5);
});
test('XR screen ray maps to table coordinates with physical scale and rotation',()=>{
 const cam=new THREE.PerspectiveCamera(60,1,.01,30);
 cam.position.set(0,1,1);cam.lookAt(0,0,0);cam.updateMatrixWorld(true);
 const vp=new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
 const arena=new THREE.Matrix4().makeScale(.5,.5,.5);
 const expected=new THREE.Vector3(.3,0,.2);
 const ndc=expected.clone().applyMatrix4(arena).applyMatrix4(vp);
 const p=tablePoint(vp,arena,(ndc.x+1)*200,(1-ndc.y)*200,400,400);
 assert.ok(p.distanceTo(expected)<1e-8);
});
test('unsupported XR and denied request return safely',async()=>{
 const absent=new XRWorldTracker({},null);assert.equal(await absent.supported(),false);
 const xr={isSessionSupported:async()=>true,requestSession:async(mode,opts)=>{
 assert.equal(mode,'immersive-ar');assert.ok(opts.requiredFeatures.includes('hit-test'));throw Error('denied');}};
 const t=new XRWorldTracker({},xr);assert.equal(await t.supported(),true);assert.equal(await t.start({}),false);assert.equal(t.busy,false);
});
test('placement needs three stable frames and does not re-place an already placed arena',()=>{
 const t=new XRWorldTracker({},null);t.status='placing';t.streak=2;t.requestPlacement();assert.equal(t.placeRequested,undefined);
 t.streak=3;t.requestPlacement();assert.equal(t.placeRequested,true);
 t.status='reference-space';t.placeRequested=false;t.requestPlacement();assert.equal(t.placeRequested,false);
});

test('mock immersive session: starts once, places, freezes on lost pose, resumes and releases resources',async()=>{
 const oldCancel=globalThis.cancelAnimationFrame;globalThis.cancelAnimationFrame=()=>{};
 const ref=new EventTarget(),viewerSpace=new EventTarget();
 const session=new EventTarget();session.visibilityState='visible';
 let canceled=0,deleted=0,rendered=0,simulated=0,ended=0,loop=null;
 session.requestReferenceSpace=async name=>name==='local'?ref:viewerSpace;
 session.requestHitTestSource=async()=>({cancel(){canceled++;}});
 session.end=async()=>{ended++;session.dispatchEvent(new Event('end'));};
 const cam=new THREE.PerspectiveCamera(60,1,.01,30);
 cam.position.set(0,1,1);cam.lookAt(0,0,0);cam.updateMatrixWorld(true);
 const g={camera:cam,scene:new THREE.Scene(),raf:1,gameState:'requesting',
 renderer:{xr:{enabled:false,setReferenceSpaceType(){},async setSession(s){assert.equal(s,session);},setReferenceSpace(s){assert.equal(s,ref);}},setAnimationLoop(fn){loop=fn;},render(){rendered++;}},
 xrStatus(){},surfaceTracker:{},startGame(){this.gameState='playing';},resume(){this.gameState='playing';},
 inputManager:{reset(){}},audioManager:{pauseAll(){}},diagnostics:{frame(){}},simulate(){simulated++;},xrEnded(){this.gameState='permission';}};
 const t=new XRWorldTracker(g,{requestSession:async()=>session});
 try{
  assert.equal(await t.start({}),true);assert.equal(g.raf,null);assert.equal(typeof loop,'function');
  const matrix=new THREE.Matrix4().elements;
  const anchor={anchorSpace:{},delete(){deleted++;}};
  let tracking=true;
  const frame={session,getViewerPose:()=>tracking?{views:[{projectionMatrix:cam.projectionMatrix.elements,transform:{inverse:{matrix:cam.matrixWorldInverse.elements}}}]}:null,
   getHitTestResults:()=>[{getPose:()=>({transform:{matrix}}),createAnchor:async()=>anchor}],
   getPose:()=>tracking?{transform:{matrix}}:null};
  loop(0,frame);loop(16,frame);loop(32,frame);t.requestPlacement();
  loop(48,frame);await Promise.resolve();for(const time of [64,94,124,154,184])loop(time,frame);
  assert.equal(t.status,'anchor');assert.equal(t.ready,true);assert.equal(g.gameState,'playing');assert.ok(simulated>0);
  const beforeAway=simulated;cam.lookAt(0,1,3);cam.updateMatrixWorld(true);loop(200,frame);
  assert.equal(t.worldReady,true);assert.equal(t.ready,false);assert.equal(g.scene.visible,true);assert.equal(simulated,beforeAway);
  cam.lookAt(0,0,0);cam.updateMatrixWorld(true);loop(216,frame);assert.equal(g.gameState,'playing');
  const before=simulated;tracking=false;loop(232,frame);assert.equal(g.gameState,'xr-lost');assert.equal(simulated,before);assert.equal(g.scene.visible,false);
  tracking=true;for(const time of [248,278,308,338,368])loop(time,frame);assert.equal(g.gameState,'playing');assert.ok(simulated>before);
  ref.dispatchEvent(new Event('reset'));loop(384,frame);assert.equal(t.ready,false);
  await t.stop();assert.equal(ended,1);assert.equal(deleted,1);assert.equal(canceled,1);assert.equal(loop,null);
  assert.equal(t.busy,false);assert.equal(g.scene.scale.x,1);assert.equal(g.renderer.xr.enabled,false);assert.ok(rendered>0);
 }finally{if(oldCancel===undefined)delete globalThis.cancelAnimationFrame;else globalThis.cancelAnimationFrame=oldCancel;}
});

test('WebXR pose evidence rejects duplicate timestamps, drift, gaps and backgrounding',()=>{
 const t=new XRWorldTracker({},null),pose=new THREE.Matrix4();
 for(const time of [0,20,40,60,80])assert.equal(t.observePose(pose,time),false);
 assert.equal(t.observePose(pose,120),true);
 assert.equal(t.observePose(pose,120),false);assert.equal(t.goodFrames,0);
 for(let i=0;i<5;i++)assert.equal(t.observePose(new THREE.Matrix4().makeTranslation(i*.006,0,0),150+i*30),false);
 assert.equal(t.goodFrames,1);
 assert.equal(t.observePose(pose,500),false);
 t.suspendEvidence();assert.equal(t.goodFrames,0);assert.equal(t.ready,false);
});
test('WebXR rejects malformed non-rigid surface transforms',()=>{
 assert.equal(horizontalPose(new THREE.Matrix4().makeScale(2,1,1).elements),false);
 assert.equal(horizontalPose(new THREE.Matrix4().makeScale(-1,1,1).elements),false);
});
