import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';
const server = await preview({ preview: { host: '127.0.0.1', port: 4173, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    headless: true,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
    ],
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    permissions: ['camera'],
  });
  const page = await context.newPage();
  const errors = [];
  const failed = [];
  const external = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => {
    if (r.url().includes('/mediapipe-hands/')) failed.push(r.url());
  });
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:4173/')) external.push(r.url());
  });
  await page.goto('http://127.0.0.1:4173/');
  await page.waitForFunction(() => window.game?.gameState === 'permission', {}, { timeout: 30000 });
  await page.locator('#practice-btn').click();
  await page.waitForFunction(
    () => window.game?.gameState === 'playing' && window.game.enemyManager.spawned >= 1,
  );
  assert.equal(await page.locator('#hud').isVisible(), true);
  assert.equal(await page.evaluate(() => window.game.handTracker.hands === undefined), true);
  await page.locator('#pause-btn').click();
  await page.waitForFunction(() => game.gameState === 'paused');
  await page.locator('#resume-btn').click();
  // Use actual pointer events to catch and throw an enemy, then clear the first wave.
  await page.evaluate(() => {
    const em = game.enemyManager;
    const e = em.enemies[0];
    e.state = 'walking';
    e.speed = 0;
    e.rigid.setGravityScale(1, true);
    e.collider.setSensor(false);
    e.rigid.setTranslation({ x: 0.4, y: 0.07, z: 0 }, true);
    e.position.set(0.4, 0, 0);
    em.spawnTimer = 60;
  });
  await page.mouse.move(282, 422);
  await page.mouse.down();
  assert.equal(await page.evaluate(() => game.inputManager.holds.size), 1);
  await page.mouse.move(375, 410, { steps: 3 });
  await page.mouse.up();
  assert.equal(await page.evaluate(() => game.inputManager.holds.size), 0);
  await page.evaluate(() => {
    const em = game.enemyManager;
    while (em.spawned < em.total) {
      em.spawnTimer = 0;
      em.beforePhysics(0.01);
    }
    for (const e of em.enemies) e.die();
  });
  await page.locator('[data-upgrade=force]').click();
  assert.deepEqual(await page.evaluate(() => [game.currentWave, game.defense.blastDamage]), [2, 115]);
  // New gameplay systems run in a real browser: boss wave, boss bar, combos, VFX buffer, best score.
  const features = await page.evaluate(() => {
    const g = window.game;
    g.gameEngine.startWave(5);
    const em = g.enemyManager;
    for (let i = 0; i < em.total; i++) {
      em.spawnTimer = 0;
      em.beforePhysics(0.01);
    }
    const boss = em.enemies.find((e) => e.kind === 'boss');
    const bossBar = !document.getElementById('boss-bar').hidden;
    const grabbed = boss?.grab('probe', boss.position) ?? null;
    for (const e of em.enemies) e.die();
    em.update(0.01);
    g.vfx.update(0.016);
    return {
      boss: Boolean(boss),
      bossBar,
      grabbed,
      combo: g.combo.best,
      particles: g.vfx.alive,
      best: document.getElementById('best-display').textContent,
    };
  });
  assert.equal(features.boss, true);
  assert.equal(features.bossBar, true);
  assert.equal(features.grabbed, false);
  assert.ok(features.combo >= 3, 'kills chained into a combo');
  assert.ok(features.particles > 0, 'death bursts rendered');
  await page.waitForFunction(() => game.gameState === 'victory');
  assert.equal(await page.locator('#record').isVisible(), true);
  await page.locator('#endless').click();
  assert.equal(await page.evaluate(() => game.currentWave), 6);
  await page.evaluate(() => {
    game.addScore(1);
    game.damageCastle(999);
  });
  await page.waitForFunction(
    () =>
      window.game.gameState === 'gameOver' &&
      document.getElementById('game-over').classList.contains('visible'),
  );
  assert.equal(await page.locator('#record').isVisible(), true);
  assert.ok(Number(await page.evaluate(() => localStorage.getItem('kale-muhafizi:best'))) > 0);
  await page.locator('#menu-btn').click();
  await page.waitForFunction(() => window.game.gameState === 'permission');
  await page.locator('#practice-btn').click();
  await page.waitForFunction(
    () => window.game?.gameState === 'playing' && window.game.enemyManager.spawned >= 1,
  );
  assert.notEqual(await page.locator('#best-display').textContent(), '0');
  await page.locator('#pause-btn').click();
  await page.locator('#game-menu-btn').click();
  await page.waitForFunction(() => window.game.gameState === 'permission');
  await page.locator('#camera-allow-btn').click();
  await page.waitForFunction(
    () => window.game.gameState === 'calibrating' && window.game.arManager.videoElement.videoWidth > 0,
    {},
    { timeout: 30000 },
  );
  for (const [x, y] of [
    [0.12, 0.32],
    [0.85, 0.32],
    [0.94, 0.78],
    [0.06, 0.78],
  ])
    await page.touchscreen.tap(x * 390, y * 844);
  await page.waitForFunction(
    () => window.game.gameState === 'playing' && window.game.surfaceTracker.isCalibrated,
  );
  await page.waitForFunction(() => window.game.enemyManager.spawned >= 1);
  assert.ok(
    await page.evaluate(() =>
      window.game.arManager.stream.getVideoTracks().some((t) => t.readyState === 'live'),
    ),
  );
  // Fake camera proves lifecycle, not real hand landmark accuracy. Wait until the local model processed a frame.
  try {
    await page.waitForFunction(
      () => window.game.handTracker.completedFrames > 0 && window.game.handTracker.tracking,
      {},
      { timeout: 30000 },
    );
  } catch (error) {
    const state = await page.evaluate(() => {
      const g = window.game,
        h = g.handTracker;
      return {
        handAvailable: g.handAvailable,
        tracking: h.tracking,
        busy: h.busy,
        lastError: h.lastError,
        completedFrames: h.completedFrames,
        videoWidth: g.arManager.videoElement.videoWidth,
      };
    });
    throw new Error(
      'Hand model did not complete a frame: ' + JSON.stringify({ state, failed, external, errors }),
      { cause: error },
    );
  }
  await page.evaluate(() => game.addScore(123));
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => game.gameState === 'paused');
  await page.locator('#resume-btn').click();
  await page.waitForFunction(() => game.gameState === 'calibrating');
  for (const [x, y] of [
    [0.15, 0.3],
    [0.85, 0.3],
    [0.92, 0.76],
    [0.08, 0.76],
  ])
    await page.touchscreen.tap(x * 844, y * 390);
  await page.waitForFunction(() => game.gameState === 'playing');
  assert.equal(await page.evaluate(() => game.score), 123);
  await page.locator('#pause-btn').click();
  await page.locator('#game-menu-btn').click();
  assert.equal(await page.evaluate(() => window.game.arManager.stream), null);
  assert.equal(await page.evaluate(() => window.game.handTracker.tracking), false);
  await page.evaluate(
    () =>
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        value: async () => {
          throw new DOMException('blocked', 'NotAllowedError');
        },
      }) && true,
  );
  await page.locator('#camera-allow-btn').click();
  await page.waitForFunction(() => game.gameState === 'permission');
  assert.match(await page.locator('#camera-status').textContent(), /izin/i);
  await page.locator('#practice-btn').click();
  await page.waitForFunction(() => game.gameState === 'playing');
  assert.deepEqual(failed, []);
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  console.log(
    'AR_BROWSER_SMOKE_PASS: mobile viewport, fake camera, four-corner calibration, local hand model, throw, upgrade, boss, victory, endless, best score, rotation, camera denial and cleanup',
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
