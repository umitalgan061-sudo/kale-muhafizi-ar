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
