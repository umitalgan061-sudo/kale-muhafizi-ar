import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Defense } from './defense.js';
import { GameEngine } from './GameEngine.js';
import { InputManager } from '../input/InputManager.js';
import { SurfaceTracker, validQuad, mapQuad } from '../ar/SurfaceTracker.js';
import { loadBest, saveBest } from './rules.js';

test('four rewards stack, reject unknown keys and reset per run', () => {
  const d = new Defense();
  for (const key of ['armor', 'force', 'energy', 'force']) assert.ok(d.upgrade(key));
  assert.equal(d.upgrade('unknown'), false);
  assert.equal(d.upgrade('constructor'), false);
  assert.equal(d.blastDamage, 145);
  assert.equal(d.recharge, 15);
  assert.equal(d.damageFactor, 0.8);
  assert.equal(new Defense().blastDamage, 85);
});
test('shockwave costs energy only on valid targets and expires in game time', () => {
  let hits = 0;
  const d = new Defense();
  const g = {
    gameState: 'playing',
    handPower: 50,
    enemyManager: { enemies: [] },
    useHandPower(n) {
      this.handPower -= n;
    },
    audioManager: { playSpellCast() {} },
    vfx: { burst() {} },
  };
  assert.equal(d.cast(g), false);
  g.enemyManager.enemies = ['climbing', 'held', 'walking'].map((state) => ({
    state,
    position: new Vector3(0, 0, 0.3),
    hit(v, amount) {
      assert.equal(state, 'walking');
      assert.equal(amount, 85);
      assert.ok(v.z > 0);
      hits++;
    },
  }));
  assert.equal(d.cast(g), true);
  assert.equal(g.handPower, 25);
  assert.equal(d.cast(g), false);
  assert.equal(hits, 1);
  d.tick(2);
  assert.equal(d.barrier, 0);
  assert.equal(d.cooldown, 3);
  d.tick(4);
  assert.equal(d.cooldown, 0);
  g.gameState = 'paused';
  assert.equal(d.cast(g), false);
  g.gameState = 'playing';
  assert.equal(d.cast(g), true);
  d.tick(6);
  assert.equal(d.cast(g), false);
});
test('four upgrade breaks, victory once and an endless sixth wave', () => {
  let choices = 0,
    wins = 0;
  const g = {
    castleHealth: 100,
    enemyManager: { reset() {}, startWave() {}, isWaveComplete: () => true },
    uiManager: { updateWave() {}, updateEnemyCount() {}, showWaveComplete() {} },
    audioManager: { playWaveComplete() {} },
    offerUpgrade() {
      choices++;
      this.gameState = 'upgrade';
    },
    finish(won) {
      assert.ok(won);
      wins++;
      this.gameState = 'victory';
    },
    addScore() {},
  };
  const engine = new GameEngine(g);
  for (let wave = 1; wave <= 6; wave++) {
    g.gameState = 'playing';
    engine.startWave(wave);
    engine.update(0.02);
    if (wave < 5) {
      assert.equal(g.gameState, 'playing');
      engine.update(2.4);
      assert.equal(choices, wave - 1);
      g.gameState = 'paused';
      engine.update(15);
      assert.equal(choices, wave - 1);
      g.gameState = 'playing';
      engine.update(0.11);
      assert.equal(choices, wave);
    }
    engine.update(0.02);
  }
  assert.equal(choices, 4);
  assert.equal(wins, 1);
  assert.equal(engine.perfectWaves, 6);
  engine.update(3);
  assert.equal(g.currentWave, 7);
});
test('a lone boss takes touch damage without any throwable enemies', () => {
  const boss = {
    kind: 'boss',
    position: new Vector3(0.3, 0, 0.1),
    health: 420,
    hit(v, n) {
      this.health -= n;
    },
    grab() {
      return false;
    },
  };
  const game = {
    enemyManager: { nearest: () => boss },
    handPower: 100,
    useHandPower(n) {
      this.handPower -= n;
    },
    audioManager: { playPunchHit() {} },
  };
  const input = new InputManager(game);
  const s = { id: 'touch-1', position: boss.position, pinch: true };
  input.interact(s);
  input.interact(s);
  assert.equal(boss.health, 365);
  assert.equal(game.handPower, 92);
  assert.equal(input.holds.size, 0);
});
test('calibration rejects reversed or cramped corners and inverts a tilted table', () => {
  const q = [
    { x: 0.15, y: 0.2 },
    { x: 0.8, y: 0.22 },
    { x: 0.98, y: 0.86 },
    { x: 0.03, y: 0.72 },
  ];
  assert.equal(validQuad([...q].reverse()), false);
  assert.equal(validQuad(q.map(({ x, y }) => ({ x: x * 0.1, y: y * 0.1 }))), false);
  const tracker = new SurfaceTracker({});
  tracker.points = q;
  tracker.isCalibrated = true;
  globalThis.innerWidth = 360;
  globalThis.innerHeight = 780;
  try {
    for (const [u, v] of [
      [0, 0],
      [1, 1],
      [0.45, 0.56],
      [0.9, 0.22],
    ]) {
      const p = mapQuad(q, u, v),
        world = tracker.screenToTableWorld(p.x * 360, p.y * 780);
      assert.ok(Math.abs(world.x - (u - 0.5) * 1.5) < 1e-5 && Math.abs(world.z - v + 0.5) < 1e-5);
    }
  } finally {
    delete globalThis.innerWidth;
    delete globalThis.innerHeight;
  }
});
test('blocked localStorage getter is safe at startup and game over', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw Error('blocked');
    },
  });
  try {
    assert.equal(loadBest(), 0);
    assert.equal(saveBest(15).best, 15);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});
