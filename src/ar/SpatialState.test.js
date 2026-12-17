import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {resetTransform,spatialState} from './SpatialState.js';
import {XRWorldTracker} from './XRWorldTracker.js';
import {visibleArea} from '../ui/TableGuide.js';
test('reference origin rebase preserves physical locations and anchor offset',()=>{
 const t=new XRWorldTracker({},null);t.pose=new THREE.Matrix4().makeTranslation(2,0,3);t.initialPose=t.pose.clone();
 t.anchorOffset=new THREE.Matrix4().makeTranslation(.4,0,.1);t.corners=[new THREE.Vector3(2,0,3)];
 const origin=new THREE.Matrix4().makeRotationY(.4).setPosition(1,0,2);
 assert.equal(t.handleReferenceReset({transform:{matrix:origin.elements}}),true);
 assert.ok(new THREE.Vector3().setFromMatrixPosition(t.pose).applyMatrix4(origin).distanceTo(new THREE.Vector3(2,0,3))<1e-8);
 assert.ok(t.corners[0].clone().applyMatrix4(origin).distanceTo(new THREE.Vector3(2,0,3))<1e-8);
 assert.equal(t.anchorOffset.elements[12],.4);assert.equal(t.ready,false);
});
test('unknown, nonrigid and tilted reset transforms cannot authorize old pose',()=>{
 assert.equal(resetTransform(null),null);
 assert.equal(resetTransform(new THREE.Matrix4().makeScale(2,1,1).elements),null);
 assert.equal(resetTransform(new THREE.Matrix4().makeRotationX(.5).elements),null);
 const t=new XRWorldTracker({},null);assert.equal(t.handleReferenceReset({}),false);assert.equal(t.invalidated,true);
});
test('tracking state separates map confidence from visibility and metric claims',()=>{
 assert.equal(spatialState({mode:'xr',active:true,tracked:true,renderable:true,visible:false}).status,'OFFSCREEN_TRACKING');
 assert.equal(spatialState({mode:'camera',active:true,tracked:true,renderable:false,visible:true}).canSimulate,false);
 assert.equal(spatialState({mode:'camera',active:true,tracked:true,renderable:true,visible:true}).metric,false);
 assert.equal(spatialState({mode:'xr',active:true,tracked:true,renderable:true,visible:true,invalidated:true}).canSimulate,false);
});
test('minimap clips dynamic arena to projection bounds',()=>{
 const poly=visibleArea(new THREE.Matrix4().identity().elements,{width:3,height:.8});
 assert.ok(poly.every(([x,z])=>Math.abs(x)<=1.00001&&Math.abs(z)<=.40001));
 assert.ok(poly.some(p=>Math.abs(p[0]-1)<1e-6));
});
