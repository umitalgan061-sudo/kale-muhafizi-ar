import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mapQuad, validQuad } from '../ar/SurfaceTracker.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { Enemy, EnemyManager } from '../game/EnemyManager.js';
import { GameEngine } from '../engine/GameEngine.js';
const quad = [
  { x: 0.1, y: 0.2 },
  { x: 0.8, y: 0.25 },
  { x: 0.95, y: 0.85 },
  { x: 0.05, y: 0.8 },
];
test('calibration projects four perspective corners exactly and rejects crossed or flat quads', () => {
  assert.ok(validQuad(quad));
  for (const [i, [u, v]] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ].entries()) {
    const p = mapQuad(quad, u, v);
    assert.ok(Math.abs(p.x - quad[i].x) < 1e-8);
    assert.ok(Math.abs(p.y - quad[i].y) < 1e-8);
  }
  assert.equal(validQuad([quad[0], quad[2], quad[1], quad[3]]), false);
  assert.equal(validQuad([quad[0], quad[0], quad[0], quad[0]]), false);
});
function fixture() {
  const noop = () => {};
  const g = {
    scene: new THREE.Scene(),
    currentWave: 1,
    gameState: 'playing',
    score: 0,
    enemiesKilled: 0,
    castleHealth: 100,
    surfaceTracker: {
      tableBounds: { width: 1.5, height: 1 },
      getRandomEdgeSpawnPosition: () => new THREE.Vector3(0.75, -0.15, 0),
    },
    audioManager: new Proxy({}, { get: () => noop }),
    uiManager: new Proxy({}, { get: () => noop }),
    addScore(n) {
      this.score += n;
    },
    damageCastle(n) {
      this.castleHealth -= n;
    },
  };
  g.physicsWorld = new PhysicsWorld(g);
  g.enemyManager = new EnemyManager(g);
  g.gameEngine = new GameEngine(g);
  return g;
}
test('Rapier enemy climbs, walks, grabs, releases and collides with finite positions', async () => {
  const g = fixture();
  await g.physicsWorld.init();
  try {
    const e = new Enemy(new THREE.Vector3(0.75, -0.15, 0), g);
    for (let i = 0; i < 60; i++) {
      e.beforePhysics(1 / 60);
      g.physicsWorld.update(1 / 60);
      e.update(1 / 60);
    }
    assert.equal(e.state, 'walking');
    assert.ok(e.position.x < 0.75);
    assert.ok(e.position.y > -0.1);
    assert.equal(e.grab('hand', new THREE.Vector3(0.4, 0, 0)), true);
    assert.equal(e.state, 'held');
    assert.equal(e.grab('other', new THREE.Vector3()), false);
    e.moveHeld(new THREE.Vector3(0.1, 0, 0.1));
    assert.equal(e.rigid.translation().x.toFixed(2), '0.10');
    e.release(new THREE.Vector3(2, 0, 0));
    assert.equal(e.state, 'thrown');
    assert.equal(e.holder, null);
    assert.ok(e.rigid.linvel().y > 0);
    for (let i = 0; i < 30; i++) {
      e.beforePhysics(1 / 60);
      g.physicsWorld.update(1 / 60);
      e.update(1 / 60);
    }
    assert.ok(Number.isFinite(e.position.x));
    e.cleanup();
    assert.equal(g.physicsWorld.bodies.size, 0);
  } finally {
    g.physicsWorld.cleanup();
  }
});
test('thrown enemy contact damages another enemy in actual Rapier simulation', async () => {
  const g = fixture();
  await g.physicsWorld.init();
  try {
    const a = new Enemy(new THREE.Vector3(-0.3, 0, 0), g),
      b = new Enemy(new THREE.Vector3(0.05, 0, 0), g);
    for (const e of [a, b]) {
      e.state = 'thrown';
      e.collider.setSensor(false);
      e.rigid.setGravityScale(0, true);
    }
    a.rigid.setLinvel({ x: 3, y: 0, z: 0 }, true);
    b.rigid.setLinvel({ x: 0, y: 0, z: 0 }, true);
    for (let i = 0; i < 12; i++) g.physicsWorld.update(1 / 60);
    assert.ok(b.health < 65, 'impact damaged target');
    a.cleanup();
    b.cleanup();
  } finally {
    g.physicsWorld.cleanup();
  }
});
test('finite wave spawns exact count and awards completion bonus once', async () => {
  const g = fixture();
  await g.physicsWorld.init();
  try {
    g.gameEngine.startWave(1);
    assert.equal(g.enemyManager.isWaveComplete(), false);
    for (let i = 0; i < 8; i++) {
      g.enemyManager.spawnTimer = 0;
      g.enemyManager.beforePhysics(0.01);
      g.enemyManager.enemies.forEach((e) => e.die());
      g.enemyManager.update(0.01);
    }
    assert.equal(g.enemyManager.spawned, 8);
    assert.equal(g.enemyManager.isWaveComplete(), true);
    const score = g.score;
    g.gameEngine.update(0.1);
    g.gameEngine.update(0.1);
    assert.equal(g.score, score + 150, 'untouched castle earns the perfect bonus once');
    g.gameEngine.update(3);
    assert.equal(g.currentWave, 2);
    assert.equal(g.enemyManager.spawned, 0);
  } finally {
    g.enemyManager.reset();
    g.physicsWorld.cleanup();
  }
});

test('damaged wave earns the plain bonus and the boss cannot be grabbed but dies to thrown impacts', async () => {
  const g = fixture();
  await g.physicsWorld.init();
  try {
    g.gameEngine.startWave(2);
    g.castleHealth -= 7;
    for (let i = 0; i < 10; i++) {
      g.enemyManager.spawnTimer = 0;
      g.enemyManager.beforePhysics(0.01);
      g.enemyManager.enemies.forEach((e) => e.die());
      g.enemyManager.update(0.01);
    }
    const score = g.score;
    g.gameEngine.update(0.1);
    assert.equal(g.score, score + 200);
    const boss = new Enemy(new THREE.Vector3(0.75, -0.15, 0), g, 5, 0, 'boss');
    assert.equal(boss.kind, 'boss');
    assert.equal(boss.radius, 0.11);
    assert.equal(boss.health, 420);
    for (let i = 0; i < 60; i++) {
      boss.beforePhysics(1 / 60);
      g.physicsWorld.update(1 / 60);
      boss.update(1 / 60);
    }
    assert.equal(boss.state, 'walking');
    assert.equal(boss.grab('hand', new THREE.Vector3()), false, 'boss is not grabbable');
    let rounds = 0;
    while (!boss.isDead && rounds < 20) {
      rounds++;
      const y = boss.rigid.translation().y;
      // Hold the boss mid-table so every throw is a fresh, comparable impact.
      boss.rigid.setTranslation({ x: 0.5, y, z: 0 }, true);
      boss.rigid.setLinvel({ x: 0, y: 0, z: 0 }, true);
      const rock = new Enemy(new THREE.Vector3(0.1, 0, 0), g);
      rock.state = 'thrown';
      rock.collider.setSensor(false);
      rock.rigid.setGravityScale(0, true);
      rock.rigid.setTranslation({ x: 0.1, y, z: 0 }, true);
      rock.rigid.setLinvel({ x: 4, y: 0, z: 0 }, true);
      for (let i = 0; i < 15; i++) g.physicsWorld.update(1 / 60);
      rock.cleanup();
    }
    assert.equal(boss.isDead, true, 'thrown enemies wear the boss down');
    assert.ok(rounds > 1, 'one hit is not enough');
    const before = g.score;
    boss.cleanup();
    assert.ok(before >= 400);
  } finally {
    g.enemyManager.reset();
    g.physicsWorld.cleanup();
  }
});

test('an enemy landing near the long edge resumes walking instead of blocking the wave', async () => {
  const g = fixture();
  await g.physicsWorld.init();
  try {
    const e = new Enemy(new THREE.Vector3(0.7, 0, 0), g);
    e.state = 'thrown';
    e.collider.setSensor(false);
    e.rigid.setGravityScale(1, true);
    for (let i = 0; i < 85; i++) {
      e.beforePhysics(1 / 60);
      g.physicsWorld.update(1 / 60);
      e.update(1 / 60);
    }
    assert.equal(e.state, 'walking');
    assert.ok(e.position.x < 0.69);
    e.cleanup();
  } finally {
    g.physicsWorld.cleanup();
  }
});

test('the opening battle and reward banner give time before the first upgrade', async () => {
  const g = fixture();
  await g.physicsWorld.init();
  try {
    let elapsed = 0;
    g.offerUpgrade = () => {
      g.gameState = 'upgrade';
    };
    g.gameEngine.startWave(1);
    while (g.gameState === 'playing' && elapsed < 25) {
      const dt = 1 / 60;
      elapsed += dt;
      g.enemyManager.beforePhysics(dt);
      g.physicsWorld.update(dt);
      for (const e of g.enemyManager.enemies) if (e.state === 'walking') e.die();
      g.enemyManager.update(dt);
      g.gameEngine.update(dt);
    }
    assert.equal(g.gameState, 'upgrade');
    assert.ok(elapsed >= 16.9 && elapsed < 17.5);
    assert.equal(g.enemiesKilled, 8);
  } finally {
    g.enemyManager.reset();
    g.physicsWorld.cleanup();
  }
});

test('the castle is hit at the end of the windup and grabbing interrupts the attack', async () => {
  const g = fixture();
  await g.physicsWorld.init();
  try {
    const e = new Enemy(new THREE.Vector3(0.25, 0, 0), g);
    g.enemyManager.enemies.push(e);
    e.state = 'walking';
    e.beforePhysics(0.01);
    assert.equal(e.state, 'attacking');
    e.beforePhysics(0.3);
    assert.equal(g.castleHealth, 100);
    e.beforePhysics(0.07);
    assert.equal(g.castleHealth, 93);
    e.beforePhysics(1.3);
    assert.ok(e.grab('test', e.position));
    e.beforePhysics(0.4);
    assert.equal(g.castleHealth, 93);
  } finally {
    g.enemyManager.reset();
    g.physicsWorld.cleanup();
  }
});
