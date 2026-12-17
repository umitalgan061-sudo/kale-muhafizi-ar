import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {assessPlane,insidePolygon,poseDelta} from './XRPlacement.js';
const polygon=(x,z)=>[{x:-x,z:-z},{x,z:-z},{x,z},{x:-x,z}];
const frame=(poly,m=new THREE.Matrix4())=>({detectedPlanes:new Set([{orientation:'horizontal',planeSpace:{},polygon:poly}]),getPose:()=>({transform:{matrix:m.elements}})});
test('plane footprint fits in sufficiently large observed polygon but rejects small/edge placement',()=>{
 const identity=new THREE.Matrix4();
 assert.equal(assessPlane(frame(polygon(.5,.4)),{},identity),'fits');
 assert.equal(assessPlane(frame(polygon(.2,.2)),{},identity),'too-small');
 assert.equal(assessPlane(frame(polygon(.5,.4)),{},new THREE.Matrix4().makeTranslation(.35,0,0)),'too-small');
 assert.equal(assessPlane(frame(polygon(.5,.4)),{},new THREE.Matrix4().makeTranslation(0,.3,0)),'unknown');
});
test('optional absent or malformed planes are not claimed verified',()=>{
 assert.equal(assessPlane({},null,new THREE.Matrix4()),'unknown');
 assert.equal(assessPlane(frame([{x:NaN,z:0}]),null,new THREE.Matrix4()),'unknown');
 assert.equal(insidePolygon(0,0,polygon(.5,.4),.015),true);
 assert.equal(insidePolygon(.495,0,polygon(.5,.4),.015),false);
});
test('rotated plane footprint and anchor displacement remain metric',()=>{
 const m=new THREE.Matrix4().makeRotationY(Math.PI/2);
 assert.equal(assessPlane(frame(polygon(.5,.4),m),{},m),'fits');
 const moved=m.clone().setPosition(.09,0,0);
 assert.ok(poseDelta(m,moved).shift>.08);
 assert.ok(Math.abs(poseDelta(m,new THREE.Matrix4()).angle-90)<1e-7);
});
