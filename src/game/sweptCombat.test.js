import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ProjectileManager, sphereHit, boxHit } from './ProjectileManager.js';
import { combatProfiles } from './combatProfiles.js';
const v=(x,y=0,z=0)=>new THREE.Vector3(x,y,z);
function fixture(){const g={scene:new THREE.Scene(),gameState:'playing',health:100,shield:false,
 damageCastle(n){this.health-=n*(this.shield?.2:1)},audioManager:{playCastleHit(){}},enemyManager:{enemies:[]}};
 return [g,new ProjectileManager(g)];}
test('swept sphere and box detect crossing with endpoints outside and reject misses',()=>{
 assert.equal(sphereHit(v(-2),v(2),v(0),1),.25);
 assert.equal(sphereHit(v(-2,2),v(2,2),v(0),1),null);
 assert.equal(boxHit(v(-2),v(2),v(-1,-1,-1),v(1,1,1)),.25);
 assert.equal(boxHit(v(-2,2),v(2,2),v(-1,-1,-1),v(1,1,1)),null);
});
test('shield intercepts flight early with existing reduced damage and no duplicate hit',()=>{
 const [g,m]=fixture();g.shield=true;
 m.launch('arrow',v(.5),10);m.update(.19);
 assert.equal(g.health,98);assert.equal(m.active.length,0);
 m.update(1);assert.equal(g.health,98);m.cleanup();
});
test('deflected projectile hits an enemy instead of the castle, and cannot reflect twice',()=>{
 const [g,m]=fixture();let damage=0;
 g.enemyManager.enemies.push({position:v(.7),radius:.07,state:'walking',takeDamage(n){damage+=n}});
 m.launch('arrow',v(.45),7);m.update(.03);
 const point=m.active[0].mesh.position.clone();
 assert.equal(m.deflect(point,v(.1)),false);
 assert.ok(m.deflect(point,v(2)));assert.equal(m.deflect(point,v(2)),false);
 m.update(1);assert.equal(g.health,100);assert.equal(damage,7);m.cleanup();
});
test('all combat profiles have bounded physical modifiers and distinct signatures within the roster',()=>{
 const profiles=Object.values(combatProfiles);
 assert.equal(profiles.length,44);
 const keys=profiles.map(p=>JSON.stringify([p.role,p.health,p.speed,p.damage,p.mass,p.armor,p.range,p.projectile]));
 assert.equal(new Set(keys).size,44);
 for(const p of profiles){assert.ok(p.health>=.8&&p.health<=1.2);assert.ok(p.armor>=0&&p.armor<=.12);}
});
