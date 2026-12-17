import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {ElementalStatus,elementalEnemyImpact} from './ElementalStatus.js';
import {ProjectileManager} from './ProjectileManager.js';
import {Defense} from '../engine/defense.js';
test('burn and poison are bounded, region-aware, expire and never stack endlessly',()=>{
 const s=new ElementalStatus();let total=0;
 s.apply('fire',10,'gate');s.apply('fire',10,'gate');
 s.tick(3,(n,r)=>{total+=n;assert.equal(r,'gate')});
 assert.ok(Math.abs(total-4.8)<1e-9);assert.equal(s.active.size,0);
 s.apply('poison',10);s.tick(4,n=>total+=n);assert.ok(Math.abs(total-8.8)<1e-9);
});
test('cold slows and repeated cold freezes; fire and ice counteract',()=>{
 const s=new ElementalStatus();s.apply('ice',10);assert.equal(s.speedFactor,.55);
 s.apply('ice',10);assert.equal(s.frozen,true);assert.equal(s.speedFactor,0);
 s.tick(.7,()=>assert.fail());assert.equal(s.frozen,false);
 s.apply('fire',10);assert.equal(s.has('ice'),false);assert.equal(s.has('fire'),false);
 s.apply('dark',10);assert.equal(s.attackFactor,.75);assert.equal(s.rechargeFactor,.75);s.clear();assert.equal(s.rechargeFactor,1);
});
test('projectile impacts apply real status only on unshielded castle',()=>{
 const g={gameState:'playing',scene:new THREE.Scene(),castle:{elemental:new ElementalStatus(),regions:{target:()=> 'gate'}},health:100,shield:true,
 damageCastle(n){this.health-=n;},audioManager:{playCastleHit(){}}};
 const m=new ProjectileManager(g);m.launch('fire',new THREE.Vector3(.5,0,0),10);m.update(1);
 assert.equal(g.castle.elemental.active.size,0);
 g.shield=false;m.launch('fire',new THREE.Vector3(.5,0,0),10);m.update(1);
 assert.equal(g.castle.elemental.has('fire'),true);m.cleanup();
});
test('lightning hits at most two nearby secondary enemies without recursion',()=>{
 const e=(x)=>({position:new THREE.Vector3(x,0,0),health:100,state:'walking',takeDamage(n){this.health-=n;}});
 const primary=e(0),near=[e(.05),e(.1),e(.15)],far=e(.5);
 elementalEnemyImpact({enemyManager:{enemies:[primary,...near,far]}},primary,'lightning',10,primary.position);
 assert.deepEqual(near.map(e=>e.health),[97,97,100]);assert.equal(far.health,100);
});
test('elemental towers fire ally shots with real enemy status and pause protection',()=>{
 const e={position:new THREE.Vector3(.35,0,0),radius:.07,state:'walking',health:100,elemental:new ElementalStatus(),takeDamage(n){this.health-=n;}};
 const g={gameState:'playing',scene:new THREE.Scene(),enemyManager:{enemies:[e]}};
 g.projectiles=new ProjectileManager(g);const d=new Defense();d.upgrade('fireTower');d.upgrade('iceTower');d.defend(g,.1);
 assert.equal(g.projectiles.active.length,2);g.gameState='paused';g.projectiles.update(2);assert.equal(e.health,100);
 g.gameState='playing';g.projectiles.update(2);assert.ok(e.health<100);assert.equal(g.projectiles.active.length,0);g.projectiles.cleanup();
});
