import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { CastleRubble,MAX_RUBBLE,rubblePlan } from './CastleRubble.js';
import { atlasUV } from './CastleMaterials.js';
test('material atlas separates stone, timber, iron and slate with inset UVs',()=>{
 const colors=[0x938879,0x73503a,0x34383a,0x454e51];
 const tiles=colors.map(c=>atlasUV(c,.5,.5).map(n=>Math.floor(n*2)).join(','));
 assert.equal(new Set(tiles).size,4);
 for(const c of colors)for(const v of [0,1])assert.ok(atlasUV(c,v,v).every(x=>x>0&&x<1));
});
test('rubble plan is bounded and deterministic for valid regions',()=>{
 assert.deepEqual(rubblePlan('unknown'),[]);
 assert.deepEqual(rubblePlan('gate'),rubblePlan('gate'));
 assert.equal(rubblePlan('keep').length,8);
 assert.ok(rubblePlan('keep').every(p=>p.size>0&&p.y>0));
});
test('Rapier rubble is bounded, moves, repairs, expires and cleans up',async()=>{
 await RAPIER.init();
 const world=new RAPIER.World({x:0,y:-9.81,z:0});
 const parent=new THREE.Group(),r=new CastleRubble({physicsWorld:{world}},parent);
 r.collapse('gate');assert.equal(r.items.length,6);
 const first=r.items[0],y=first.mesh.position.y;
 world.step();r.update(1/60);assert.notEqual(first.mesh.position.y,y);
 r.removeRegion('gate');assert.equal(r.items.length,0);assert.equal(parent.children.length,0);
 for(let i=0;i<6;i++)r.collapse('keep');assert.equal(r.items.length,MAX_RUBBLE);
 r.update(4);assert.equal(r.items.length,0);
 r.collapse('gate');r.cleanup();assert.equal(parent.children.length,0);world.free();
});
