import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ProjectileManager } from './ProjectileManager.js';
import { combatProfiles, combatProfile } from './combatProfiles.js';
import { roster } from './roster.js';
const fixture = () => {
 const game={ scene:new THREE.Scene(), gameState:'playing', health:100,
   damageCastle(n){ this.health-=n; }, audioManager:{playCastleHit(){}} };
 const manager=new ProjectileManager(game);
 return {game,manager};
};
test('all 44 characters resolve combat profiles; ten have implemented ranged attacks',()=>{
 assert.deepEqual(Object.keys(combatProfiles),Object.keys(roster));
 assert.equal(Object.values(combatProfiles).filter(p=>p.projectile).length,10);
 assert.equal(combatProfile('greenwood').projectile,'arrow');
 assert.equal(combatProfile('grunt').projectile,null);
});
test('projectile flies, freezes on loss, damages exactly once at impact and recycles',()=>{
 const {game,manager}=fixture();
 assert.ok(manager.launch('arrow',new THREE.Vector3(.45,0,0),7));
 manager.update(.05); assert.equal(game.health,100);
 const p=manager.active[0], age=p.age;
 game.gameState='locating'; manager.update(5); assert.equal(p.age,age);
 game.gameState='playing'; manager.update(1);
 assert.equal(game.health,93); assert.equal(manager.active.length,0);
 manager.update(1); assert.equal(game.health,93);
 assert.ok(manager.launch('arrow',new THREE.Vector3(.4,0,0),7));
 assert.equal(manager.active[0].mesh,p.mesh);
 manager.cleanup(); assert.equal(game.scene.children.length,0);
});
test('projectile budget, invalid input and reset prevent uncontrolled damage or objects',()=>{
 const {game,manager}=fixture();
 assert.equal(manager.launch('unknown',new THREE.Vector3(),7),false);
 assert.equal(manager.launch('fire',new THREE.Vector3(),NaN),false);
 for(let i=0;i<32;i++) assert.ok(manager.launch('fire',new THREE.Vector3(.4,0,0),1));
 assert.equal(manager.launch('fire',new THREE.Vector3(),1),false);
 manager.reset(); manager.update(2);
 assert.equal(game.health,100); assert.equal(game.scene.children.length,0); manager.cleanup();
});
