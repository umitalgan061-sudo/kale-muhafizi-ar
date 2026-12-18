import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {rigid,perspective,usableFrame,assessNativeSurface} from './NativeFrame.js';
import {validNativeFrame} from './NativeWorldTracker.js';
const pose=new THREE.Matrix4(),m=pose.toArray(),p=new THREE.PerspectiveCamera(60,1,.01,30).projectionMatrix.toArray();
test('native camera rejects singular, mirrored, scaled and tilted anchor transforms',()=>{
 assert.equal(rigid(m,true),true);assert.equal(rigid(new THREE.Matrix4().makeScale(-1,1,1).toArray()),false);
 assert.equal(rigid(new THREE.Matrix4().makeScale(1,0,1).toArray()),false);assert.equal(rigid(new THREE.Matrix4().makeRotationX(.4).toArray(),true),false);
 assert.equal(perspective(p),true);assert.equal(perspective(m),false);
});
test('native timestamp and display geometry prevent stale rendering',()=>{
 const f={version:1,token:2,seq:3,timestamp:200,viewport:[800,600],tracking:true,view:m,projection:p};
 assert.equal(validNativeFrame(f,2,2,199),true);assert.equal(validNativeFrame(f,2,2,200),false);
 assert.equal(usableFrame(f,100,200,[400,300]),true);assert.equal(usableFrame(f,100,251,[400,300]),false);
 assert.equal(usableFrame(f,100,120,[300,400]),false);
});
test('a single observed native plane must contain the footprint; disconnected polygons are not unioned',()=>{
 const plane=(id,w,h)=>({id,pose:m,poly:[[-w,-h],[w,-h],[w,h],[-w,h]]});
 assert.equal(assessNativeSurface([plane('a',.8,.5)],pose,1,.7),'fits');
 assert.equal(assessNativeSurface([plane('a',.3,.4),plane('b',.8,.2)],pose,1,.7),'observed-incomplete');
 assert.equal(assessNativeSurface([],pose,1,.7),'unknown');
});
