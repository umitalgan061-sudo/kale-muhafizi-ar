import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {NativeWorldTracker,validNativeFrame} from './NativeWorldTracker.js';
const m=new THREE.Matrix4().identity().toArray(),projection=new THREE.PerspectiveCamera(60,1,.01,30).projectionMatrix.toArray();
const packet={version:1,timestamp:100,viewport:[800,600]};
test('native frame contract rejects stale, wrong-session or malformed pose packets',()=>{
 const p={...packet,token:2,seq:4,tracking:true,view:m,projection,hit:[1,0,2],anchor:m};
 assert.equal(validNativeFrame(p,2,3),true);
 assert.equal(validNativeFrame(p,2,4),false);
 assert.equal(validNativeFrame(p,1,3),false);
 assert.equal(validNativeFrame({...p,projection:[NaN]},2,3),false);
 assert.equal(validNativeFrame({...packet,token:2,seq:5,tracking:false},2,4),true);
});
test('native adapter accepts only active session and invalidates native error',()=>{
 const t=new NativeWorldTracker({},{});t.busy=true;t.token=2;t.seq=0;
 assert.equal(t.receive({...packet,token:1,seq:2,tracking:false},100),false);
 assert.equal(t.receive({...packet,token:2,seq:1,tracking:false},100),true);
 assert.equal(t.receive({...packet,token:2,seq:1,tracking:false},110),false);
 t.receive({token:2,error:'camera unavailable'});assert.equal(t.invalidated,true);assert.equal(t.packet,null);
});
test('four native horizontal points use actual game bounds and native anchor command',()=>{
 let anchor=null;const g={surfaceTracker:{},physicsWorld:{resizeTable(){}}};
 const t=new NativeWorldTracker(g,{anchor:(token,p)=>anchor=JSON.parse(p)});t.token=2;t.reticle={};t.cornerMode=true;t.mark=()=>{};
 for(const [x,z] of [[-.75,-.5],[.75,-.5],[.75,.5],[-.75,.5]])t.select(new THREE.Vector3(x,0,z));
 assert.equal(t.placed,true);assert.ok(t.physicalSize.width>1.4);assert.ok(Math.abs(g.surfaceTracker.tableBounds.width*t.scale-t.physicalSize.width)<1e-8);
 assert.equal(anchor.length,7);assert.ok(Math.abs(anchor[6]-1)<1e-6);assert.equal(t.ready,false);
});

function trackingFixture(){
 const noop=()=>{};
 const g={scene:new THREE.Scene(),renderer:{render:noop},surfaceTracker:{},physicsWorld:{resizeTable:noop},
  inputManager:{reset:noop},audioManager:{pauseAll:noop},xrStatus:noop,
  startGame(){this.gameState='playing';this.starts=(this.starts||0)+1;},resume(){this.gameState='playing';},simulate:noop};
 const t=new NativeWorldTracker(g,{});
 Object.assign(t,{busy:true,token:2,seq:-1,lastTimestamp:-1,received:-Infinity,renderedSeq:-1,frameAges:[],
  placed:true,scale:1,physicalSize:{width:1,depth:1},initialPose:new THREE.Matrix4().makeTranslation(0,0,-2)});
 t.resetAnchorEvidence();
 let seq=0;
 const frame=(now,{shift=0,angle=0,tracking=true,anchor=true,render=true,...rest}={})=>{
  const pose=new THREE.Matrix4().makeRotationY(angle*Math.PI/180).setPosition(shift,0,-2).toArray();
  const result=t.receive({...packet,token:2,seq:++seq,timestamp:1000+now,tracking,view:m,projection,
   anchor:anchor?pose:null,...rest},now);
  if(render)t.tick(now);
  return result;
 };
 return {t,g,frame};
}
globalThis.innerWidth=800;globalThis.innerHeight=600;
test('R30 requires five distinct frames and 120ms of received evidence, not render time',()=>{
 const {t,g,frame}=trackingFixture();
 for(const now of [0,20,40,60,80])frame(now);
 assert.equal(t.goodFrames,5);assert.equal(t.worldReady,false);
 t.tick(140);assert.equal(t.worldReady,false);assert.equal(g.starts,undefined);
 frame(141);assert.equal(t.worldReady,true);assert.equal(g.starts,1);
 t.tick(292);assert.equal(t.worldReady,false);assert.equal(t.castleVisible,false);assert.equal(g.gameState,'xr-lost');
});
test('R30 cumulative translation and angular drift reset the reference window',()=>{
 for(const drift of ['shift','angle']){
  const {t,frame}=trackingFixture();
  for(let i=0;i<5;i++)frame(i*30,{[drift]:i*(drift==='shift'?.006:.6)});
  assert.equal(t.worldReady,false);assert.equal(t.goodFrames,1);
  for(let i=5;i<9;i++)frame(i*30,{[drift]:4*(drift==='shift'?.006:.6)});
  assert.equal(t.worldReady,true);
 }
});
test('R30 irregular evidence, sensor gaps, and arrival gaps do not bridge tracking interruptions',()=>{
 const {t,frame}=trackingFixture();
 for(const now of [0,10,34,71,125])frame(now);
 assert.equal(t.worldReady,true);
 frame(300);assert.equal(t.goodFrames,1);
 frame(330,{timestamp:1500});assert.equal(t.goodFrames,1);
});
test('R30 old sessions are isolated; duplicates, decreasing timestamps and invalid matrices reset readiness',()=>{
 const {t,frame}=trackingFixture();
 for(let i=0;i<5;i++)frame(i*30);
 assert.equal(t.worldReady,true);
 assert.equal(frame(130,{token:1,render:false}),false);assert.equal(t.worldReady,true);
 assert.equal(frame(140,{timestamp:1120,render:false}),false);assert.equal(t.worldReady,false);
 frame(150);assert.equal(t.goodFrames,1);
 assert.equal(frame(160,{view:[NaN],render:false}),false);assert.equal(t.goodFrames,0);
 frame(170);assert.equal(t.goodFrames,1);
 assert.equal(frame(180,{seq:t.seq,render:false}),false);assert.equal(t.goodFrames,0);
});
test('R30 tracking loss between renders and anchor loss require fresh recovery evidence',()=>{
 const {t,frame}=trackingFixture();
 for(let i=0;i<5;i++)frame(i*30);
 frame(130,{tracking:false,render:false});assert.equal(t.ready,false);
 frame(150);assert.equal(t.goodFrames,1);
 for(const now of [180,210,240,270])frame(now);
 assert.equal(t.worldReady,true);
 frame(280,{anchor:false,render:false});assert.equal(t.ready,false);
 frame(300);assert.equal(t.goodFrames,1);
 t.suspendEvidence();assert.equal(t.packet,null);assert.equal(t.goodFrames,0);
 frame(330);assert.equal(t.goodFrames,1);
});
test('R30 separates world confidence from screen visibility and rejects a large jump',()=>{
 const {t,frame}=trackingFixture();
 const offscreen=new THREE.Matrix4().makeTranslation(10,0,0).toArray();
 for(let i=0;i<5;i++)frame(i*30,{view:offscreen});
 assert.equal(t.worldReady,true);assert.equal(t.castleVisible,false);assert.equal(t.ready,false);
 frame(150,{shift:.09});assert.equal(t.worldReady,false);assert.equal(t.goodFrames,0);
});
test('R30 unobserved frames do not extend the rendered evidence window',()=>{
 const {t,frame}=trackingFixture();
 for(const now of [0,30,60,90])frame(now);
 for(const now of [120,150,180,210,240])frame(now,{render:false});
 frame(270);assert.equal(t.goodFrames,1);assert.equal(t.worldReady,false);
});
