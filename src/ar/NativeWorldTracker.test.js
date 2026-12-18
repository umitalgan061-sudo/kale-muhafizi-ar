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
 assert.equal(anchor.length,7);assert.ok(Math.abs(anchor[6]-1)<1e-6);assert.equal(t.ready,undefined);
});
