import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {fitCornerArena} from './XRPlacement.js';
import {XRWorldTracker} from './XRWorldTracker.js';
const v=(x,z,y=0)=>new THREE.Vector3(x,y,z);
test('metric four corners produce a larger than fixed arena, uniform scale and real aspect ratio',()=>{
 const q=[v(-.75,-.5),v(.75,-.5),v(.75,.5),v(-.75,.5)];
 const rect=fitCornerArena(q);
 assert.ok(rect);assert.ok(rect.width>1.4&&rect.depth>.9);
 assert.ok(Math.abs(rect.bounds.width*rect.scale-rect.width)<1e-9);
 assert.ok(Math.abs(rect.bounds.height*rect.scale-rect.depth)<1e-9);
 assert.ok(Math.abs(rect.pose.determinant()-1)<1e-9);
 const turned=q.map(p=>p.clone().applyAxisAngle(new THREE.Vector3(0,1,0),1.2).add(v(1,2,.8)));
 const other=fitCornerArena(turned);assert.ok(other);assert.ok(Math.abs(other.width-rect.width)<1e-8);
});
test('rejects inconsistent heights, nonrectangular and reversed corners',()=>{
 const q=[v(-.75,-.5),v(.75,-.5),v(.75,.5),v(-.75,.5)];
 assert.equal(fitCornerArena([q[0],q[1],v(.75,.5,.2),q[3]]),null);
 assert.equal(fitCornerArena([q[0],q[1],v(.3,.5),q[3]]),null);
 assert.equal(fitCornerArena([...q].reverse()),null);
});
test('separate XR hit frames preserve prior corners and anchor the final rectangle',()=>{
 const g={};const t=new XRWorldTracker(g,null);t.cornerMode=true;t.status='placing';
 let placed=null;t.place=(hit,m,rect)=>{placed=rect;};
 const m=(x,z,y=0)=>new THREE.Matrix4().makeTranslation(x,y,z).elements;
 t.captureCorner({},null,m(-.75,-.5));t.captureCorner({},null,m(.75,-.5));assert.equal(t.corners.length,2);
 t.captureCorner({},null,m(.75,-.5));assert.equal(t.corners.length,2);
 t.captureCorner({},null,m(.75,.5,.3));assert.equal(t.corners.length,2);
 t.captureCorner({},null,m(.75,.5));t.captureCorner({},null,m(-.75,.5));
 assert.equal(t.corners.length,4);assert.ok(placed.width>1.4);assert.equal(t.planeStatus,'corners-only');
});
