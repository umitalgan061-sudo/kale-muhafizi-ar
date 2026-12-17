import test from 'node:test';
import assert from 'node:assert/strict';
import { CastleRegions,sections } from './CastleRegions.js';
test('ten sections partition 100 health and localized damage leaves other regions intact',()=>{
 const r=new CastleRegions();assert.equal(Object.keys(sections).length,10);assert.equal(r.total,100);
 r.setTotal(94,'gate');assert.equal(r.hp.gate,6);assert.equal(r.hp.keep,20);assert.equal(r.total,94);
 r.setTotal(88,'gate');assert.equal(r.hp.gate,0);assert.equal(r.hp.keep,20);
});
test('damage overflow preserves global health and repair restores destroyed sections',()=>{
 const r=new CastleRegions();r.setTotal(50,'gate');assert.equal(r.total,50);assert.equal(r.hp.gate,0);
 r.setTotal(100);assert.equal(r.total,100);assert.equal(r.hp.gate,12);
 r.setTotal(-10);assert.equal(r.total,0);r.reset();assert.equal(r.total,100);
});
test('target selection prefers reachable damaged sections and avoids destroyed ones',()=>{
 const r=new CastleRegions(),p={x:0,z:.4};
 assert.equal(r.target(p),'gate');r.setTotal(88,'gate');assert.notEqual(r.target(p),'gate');
 assert.equal(r.target({x:NaN,z:0}),'keep');
});
