import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Scene} from 'three';
import {TacticalDirector,tacticFor} from './TacticalDirector.js';
import {BossDirector,bossPatterns} from './BossDirector.js';
import {byRole} from './roster.js';
import {Defense} from '../engine/defense.js';
import {ProjectileManager} from './ProjectileManager.js';
const actor=(modelId,x,z,health=50)=>({modelId,state:'walking',position:new Vector3(x,0,z),health,maxHealth:100,combat:{range:.27},
 rigid:{translation:()=>({x,z})},heal(n){this.health=Math.min(this.maxHealth,this.health+n);}});
test('tactical support heals and buffs nearby units without advancing while paused',()=>{
 const g={gameState:'playing'},d=new TacticalDirector(g);
 const healer=actor('shaman',.4,0),guard=actor('legion',.4,.1),cmd=actor('ember',.4,-.1),ally=actor('han',.42,0,20);
 d.update(.18,[healer,guard,cmd,ally]);
 assert.equal(ally.health,28);assert.equal(ally.supportArmor,.12);assert.equal(ally.supportSpeed,1.12);
 g.gameState='locating';d.update(10,[healer,guard,cmd,ally]);assert.equal(ally.health,28);
});
test('flanking steering differs from direct path and stays finite',()=>{
 const g={gameState:'playing'},d=new TacticalDirector(g),a=actor('ninja',.5,0),b=actor('grunt',-.5,0);
 d.update(.18,[a,b]);assert.ok(Math.abs(a.steering.z)>.1);assert.equal(b.steering.z,0);assert.equal(tacticFor('shaman'),'healer');
});
test('seven bosses have three actions each and phase two is health gated',()=>{
 assert.deepEqual(Object.keys(bossPatterns).sort(),[...byRole.boss].sort());
 for(const id of byRole.boss){const d=new BossDirector(id);assert.equal(new Set(d.pattern.map(a=>a.kind)).size,3);
 d.tick({health:49,maxHealth:100,game:{}},.1);assert.equal(d.phase,2);}
});
test('boss attack cycle executes strike, pulse, guard and expires on game ticks',()=>{
 const d=new BossDirector('boss'),g={health:100,damageCastle(n){this.health-=n;},audioManager:{playCastleHit(){}}};
 const e={damage:10,health:100,maxHealth:100,game:g,position:new Vector3()};
 d.attack(e);d.attack(e);assert.ok(g.health<82);d.attack(e);assert.equal(d.guard,1.2);d.tick(e,1.3);assert.equal(d.guard,0);
});
test('archery upgrade fires real allied projectile and freezes on pause',()=>{
 const enemy=actor('grunt',.4,0,50);enemy.radius=.07;enemy.takeDamage=n=>enemy.health-=n;
 const g={gameState:'playing',scene:new Scene(),enemyManager:{enemies:[enemy]},damageCastle(){assert.fail('friendly fire');}};
 g.projectiles=new ProjectileManager(g);const d=new Defense();assert.ok(d.upgrade('archery'));
 d.defend(g,.1);assert.equal(g.projectiles.active.length,1);
 g.gameState='paused';d.defend(g,10);g.projectiles.update(10);assert.equal(enemy.health,50);
 g.gameState='playing';g.projectiles.update(1);assert.equal(enemy.health,34);g.projectiles.cleanup();
});
