import { installTableCamera, testMap, testWideScan } from './table-camera.mjs';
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
  page.on('pageerror', (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  page.on('requestfailed', (r) => {
    if (r.url().includes('/mediapipe-hands/')) failed.push(r.url());
  });
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:4173/')) external.push(r.url());
  });
  await page.goto('http://127.0.0.1:4173/');
  await page.waitForFunction(() => window.game?.gameState === 'permission', {}, { timeout: 30000 });
  await page.waitForFunction(() => game.enemyManager.warriors.models.size === 4);
  await page.locator('#armory-btn').click();
  for (const kind of ['grunt', 'runner', 'tank', 'boss']) {
    const unit = await page.evaluate(() => {
      const a = game.armory.actor;
      return [
        a.kind,
        a.mesh.isSkinnedMesh,
        !!a.mesh.material.normalMap,
        !!a.mesh.material.map,
        a.mesh.skeleton.bones.length,
      ];
    });
    assert.deepEqual(unit, [kind, true, true, true, 14]);
    await page.locator('#unit-next').click();
  }
  // A retry tap must reach the button, even on the draggable preview.
  await page.route('**/units/shogun.glb', (route) => route.abort(), { times: 1 });
  await page.selectOption('#unit-picker', 'shogun');
  await page.waitForSelector('#unit-retry');
  assert.equal(await page.isDisabled('#unit-pick'), true);
  await page.locator('#unit-retry').tap();
  await page.waitForFunction(() => game.armory.actor?.kind === 'shogun');
  const ids = await page
    .locator('#unit-picker option')
    .evaluateAll((options) => options.map((o) => o.value));
  assert.equal(ids.length, 44);
  for (const id of ids) {
    await page.selectOption('#unit-picker', id);
    await page.waitForFunction((id) => game.armory.actor?.kind === id, id);
    assert.ok(
      await page.evaluate(() => {
        const a = game.armory.actor;
        return !!(
          a.mesh.material.normalMap &&
          a.mesh.material.map &&
          a.mesh.skeleton.bones.length === 14 &&
          game.enemyManager.warriors.models.size <= 10
        );
      }),
      id,
    );
  }
  await page.selectOption('#unit-picker', 'han');
  await page.waitForFunction(() => game.armory.actor?.kind === 'han');
  await page.locator('#unit-pick').click();
  assert.equal(await page.locator('#unit-pick').getAttribute('aria-pressed'), 'true');
  await page.locator('#unit-zoom').click();
  assert.equal(await page.locator('#unit-zoom').textContent(), 'Tam boy');
  await page.locator('#armory-close').click();
  await page.waitForSelector('#canvas-container canvas', { state: 'attached' });
  await page.locator('#practice-btn').click();
  await page.waitForFunction(() => game.gameEngine.phase === 'preparation');
  assert.equal(await page.locator('#wave-preparation').isVisible(), true);
  assert.equal(await page.evaluate(() => game.enemyManager.spawned), 0);
  await page.locator('#pause-btn').click();
  const frozenPreparation = await page.evaluate(() => game.gameEngine.preparation.remaining);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => game.gameEngine.preparation.remaining), frozenPreparation);
  await page.locator('#resume-btn').click();
  await page.locator('#wave-ready').click();
  await page.waitForFunction(
    () => window.game?.gameState === 'playing' && window.game.enemyManager.spawned >= 1,
  );
  assert.equal(await page.locator('#hud').isVisible(), true);
  assert.equal(await page.evaluate(() => window.game.handTracker.hands === undefined), true);
  await page.locator('#pause-btn').click();
  await page.waitForFunction(() => game.gameState === 'paused');
  await page.locator('#resume-btn').click();
  assert.ok(await page.evaluate(() => game.enemyManager.enemies[0].warrior?.mesh.isSkinnedMesh));
  assert.equal(await page.evaluate(() => game.enemyManager.enemies[0].warrior?.kind), 'han');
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
  await page.waitForFunction(() => game.gameEngine.nextWaveIn !== null && game.gameState === 'playing');
  assert.equal(await page.locator('#upgrade').isVisible(), false);
  await page.locator('[data-upgrade=force]').click();
  assert.deepEqual(await page.evaluate(() => [game.currentWave, game.defense.blastDamage]), [2, 115]);
  // New gameplay systems run in a real browser: boss wave, boss bar, combos, VFX buffer, best score.
  const features = await page.evaluate(async () => {
    const g = window.game;
    g.gameEngine.startWave(5);
    const em = g.enemyManager;
    for (let i = 0; i < em.total; i++) {
      em.spawnTimer = 0;
      em.beforePhysics(0.01);
    }
    await Promise.all([...em.warriors.pending.values()]);
    em.update(0);
    const allLoaded =
      em.enemies.length === em.total && em.enemies.every((e) => e.warrior?.kind === e.modelId);
    const boss = em.enemies.find((e) => e.kind === 'boss');
    const bossBar = !document.getElementById('boss-bar').hidden;
    const grabbed = boss?.grab('probe', boss.position) ?? null;
    for (const e of em.enemies) e.die();
    em.update(0.01);
    g.vfx.update(0.016);
    return {
      allLoaded,
      boss: Boolean(boss),
      bossBar,
      grabbed,
      combo: g.combo.best,
      particles: g.vfx.alive,
      best: document.getElementById('best-display').textContent,
    };
  });
  assert.equal(features.allLoaded, true);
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
  await page.waitForFunction(() => game.gameEngine.phase === 'preparation');
  assert.equal(await page.locator('#wave-preparation').isVisible(), true);
  assert.equal(await page.evaluate(() => game.enemyManager.spawned), 0);
  await page.locator('#wave-ready').click();
  await page.waitForFunction(
    () => window.game?.gameState === 'playing' && window.game.enemyManager.spawned >= 1,
  );
  assert.notEqual(await page.locator('#best-display').textContent(), '0');
  await page.locator('#pause-btn').click();
  await page.locator('#game-menu-btn').click();
  await page.waitForFunction(() => window.game.gameState === 'permission');
  await page.evaluate(installTableCamera);
  await page.locator('#camera-allow-btn').click();
  await page.waitForFunction(
    () => window.game.gameState === 'calibrating' && window.game.arManager.videoElement.videoWidth > 0,
    {},
    { timeout: 30000 },
  );
  // Default is live scan. Use actual moving video and per-frame taps; preserve
  // the full existing single-frame regression suite using its explicit fallback.
  await page.evaluate(() => (window.testScene={x:0,y:0,angle:0,scale:1}));
  await page.waitForTimeout(450);
  await page.touchscreen.tap(.12*390,.32*844);
  await page.waitForFunction(()=>game.tableLock.scanCount===1,{}, {timeout:60000});
  assert.equal(await page.locator('#snapshot').isHidden(),true);
  await page.evaluate(()=>window.testScene={x:-22,y:12,angle:0,scale:1});
  await page.waitForTimeout(500);
  await page.touchscreen.tap(.85*390-22,.32*844+12);
  await page.waitForFunction(()=>game.tableLock.scanCount===2,{}, {timeout:30000});
  await page.evaluate(()=>window.testScene={x:18,y:-10,angle:0,scale:1});
  await page.waitForTimeout(500);
  await page.touchscreen.tap(.94*390+18,.78*844-10);
  await page.waitForFunction(()=>game.tableLock.scanCount===3,{}, {timeout:30000});
  await page.evaluate(()=>window.testScene={x:0,y:0,angle:0,scale:1});
  await page.waitForTimeout(500);
  await page.touchscreen.tap(.06*390,.78*844);
  await page.waitForFunction(()=>game.gameState==='playing',{}, {timeout:30000});
  assert.equal(await page.locator('#snapshot').isHidden(),true);
  await page.locator('#pause-btn').click();
  await page.locator('#recalibrate-btn').click();
  await page.locator('#calibration-legacy').click();
  await page.evaluate(()=>window.testScene='flat');
  await page.waitForTimeout(450);
  const select = async () => {
    for (const [x, y] of [
      [0.12, 0.32],
      [0.85, 0.32],
      [0.94, 0.78],
      [0.06, 0.78],
    ])
      await page.touchscreen.tap(x * 390, y * 844);
  };
  await select();
  await page.waitForFunction(
    () =>
      game.gameState === 'calibrating' &&
      document.getElementById('calibration-instruction').textContent.includes('düz'),
    {},
    { timeout: 60000 },
  );
  await page.evaluate(() => (window.testScene = { x: 0, y: 0, angle: 0, scale: 1 }));
  await page.waitForTimeout(450);
  await page.touchscreen.tap(70, 280);
  await page.locator('#calibration-undo').click();
  assert.equal(await page.evaluate(() => game.corners.length), 0);
  await select();
  await page.waitForFunction(
    () => window.game.gameState === 'playing' && window.game.surfaceTracker.isCalibrated,
  );
  await page.locator('#wave-ready').click();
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
  await page.evaluate(() => {
    game.addScore(123);
    window.testScene = { x: 28, y: -83, angle: 0.19, scale: 0.68 };
  });
  await page.waitForFunction(
    () =>
      game.gameState === 'playing' &&
      game.surfaceTracker.points[0].y > 0.245 &&
      game.surfaceTracker.points[0].x > 0.28,
  );
  const errorsPx = await page.evaluate(() => {
    const { x, y, angle, scale } = testScene;
    return [
      [0.12, 0.32],
      [0.85, 0.32],
      [0.94, 0.78],
      [0.06, 0.78],
    ].map(([u, v], i) => {
      const a = u * 390 - 195,
        b = v * 844 - 450,
        p = game.surfaceTracker.points[i];
      return Math.hypot(
        p.x * 390 - 195 - x - scale * (a * Math.cos(angle) - b * Math.sin(angle)),
        p.y * 844 - 450 - y - scale * (b * Math.cos(angle) + a * Math.sin(angle)),
      );
    });
  });
  assert.ok(Math.max(...errorsPx) < 8, JSON.stringify(errorsPx));
  console.log('Corner errors (CSS pixels)', errorsPx);
  await page.evaluate(() => (window.testScene = 'floor'));
  await page.waitForFunction(() => game.gameState === 'locating');
  const progress = () =>
    page.evaluate(() => [game.score, game.currentWave, game.castleHealth, game.enemyManager.spawnTimer]);
  const frozen = await progress();
  assert.equal(await page.locator('#canvas-container').isVisible(), false);
  await page.waitForTimeout(800);
  assert.deepEqual(await progress(), frozen);
  // Find the same surface from a crop after losing all visual contact.
  await page.evaluate(() => (window.testScene = { x: 0, y: 0, angle: 0, scale: 2.2 }));
  await page.waitForFunction(
    () => game.gameState === 'playing' && game.surfaceTracker.points[0].x < -0.15,
  );
  await page.waitForSelector('#overview');
  await page.evaluate(() => (window.testScene = { x: 235, y: 0, angle: 0, scale: 2.2 }));
  await page.waitForFunction(() => game.gameState === 'framing');
  await page.waitForSelector('#frame-guide');
  const edge = await progress();
  await page.waitForTimeout(350);
  assert.deepEqual(await progress(), edge);
  await page.evaluate(() => (window.testScene = { x: -18, y: 47, angle: -0.14, scale: 0.9 }));
  await page.waitForFunction(
    () =>
      game.gameState === 'playing' &&
      game.surfaceTracker.points[0].x > 0 &&
      game.surfaceTracker.points[0].x < 0.12,
  );
  assert.equal(await page.evaluate(() => game.score), 123);
  assert.equal(await page.locator('#canvas-container').isVisible(), true);
  await page.locator('#pause-btn').click();
  await page.locator('#resume-btn').click();
  await page.waitForFunction(() => game.gameState === 'playing');
  await page.locator('#pause-btn').click();
  await page.locator('#board-toggle').click();
  assert.equal(await page.evaluate(()=>game.castle.board.visible),false);
  await page.locator('#board-toggle').click();
  assert.equal(await page.evaluate(()=>game.castle.board.visible),true);
  await page.locator('#overview-toggle').click();
  assert.equal(await page.locator('#overview-toggle').getAttribute('aria-pressed'), 'false');
  await page.locator('#pause-practice').click();
  assert.deepEqual(await page.evaluate(() => [game.mode, game.score]), ['practice', 123]);
  await page.locator('#pause-btn').click();
  await page.locator('#game-menu-btn').click();
  await page.evaluate(() => window.finishCameraTest());
  assert.equal(await page.evaluate(() => window.game.tableLock.worker), null);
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
  await page.evaluate(()=>game.damageCastle(12,'gate'));
  assert.equal(await page.evaluate(()=>game.castle.regions.hp.gate),0);
  assert.equal(await page.evaluate(()=>game.castle.regionMeshes.gate.visible),false);
  assert.equal(await page.evaluate(()=>Math.round(game.castle.regions.total)),88);
  await page.evaluate(()=>game.repairCastle(100));
  assert.equal(await page.evaluate(()=>game.castle.regionMeshes.gate.visible),true);
  await page.goto('http://127.0.0.1:4173/masa.html');
  console.log('Map maximum reprojection error (pixels)', await page.evaluate(testMap));
  console.log('Wide planar scan (synthetic pixels)',await page.evaluate(testWideScan));
  // Native bridge mock exercises the real WebGL material shader, not hardware depth.
  const nativeContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await nativeContext.addInitScript(()=>{window.KaleNative={platform:'arkit',start(){},stop(){},anchor(){},setDepth(){}};});
  const nativePage=await nativeContext.newPage(),shaderErrors=[];
  nativePage.on('pageerror',e=>shaderErrors.push(e.message));
  nativePage.on('console',m=>{if(m.type()==='error'&&/shader|WebGLProgram/i.test(m.text()))shaderErrors.push(m.text());});
  await nativePage.goto('http://127.0.0.1:4173/');
  await nativePage.waitForFunction(()=>window.game?.gameState==='permission');
  await nativePage.locator('#practice-btn').click();
  await nativePage.waitForFunction(()=>game.gameState==='playing');
  await nativePage.locator('#pause-btn').click();
  const pixels=await nativePage.evaluate(()=>{
    const g=game,r=g.renderer,gl=r.getContext(),depth=g.xrWorld.depth;
    const count=()=>{r.render(g.scene,g.camera);const a=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,a);let n=0;for(let i=3;i<a.length;i+=4)if(a[i]>20)n++;return n;};
    depth.disable();const before=count();
    depth.update(g.scene,r,{seq:1,timestamp:1,projection:g.camera.projectionMatrix.toArray(),depth:{width:32,height:24,timestamp:1,mm:Array(768).fill(100)}},true);
    const hidden=count();depth.disable();const after=count();
    return {before,hidden,after};
  });
  console.log('Native occlusion synthetic WebGL alpha pixels',pixels);
  assert.ok(pixels.before>100&&pixels.hidden<pixels.before*.2&&pixels.after>=pixels.before*.95,JSON.stringify(pixels));
  assert.deepEqual(shaderErrors,[]);await nativeContext.close();
  // A GPU without WebGL2 must show a recoverable error, not a false AR session.
  const noGPU = await browser.newContext();
  await noGPU.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      if(type==='webgl2')return null;
      return original.call(this,type,...args);
    };
  });
  const noGPUPage=await noGPU.newPage();
  await noGPUPage.goto('http://127.0.0.1:4173/');
  await noGPUPage.waitForFunction(()=>game.gameState==='permission');
  assert.match(await noGPUPage.locator('#camera-status').textContent(),/WebGL 2/);
  assert.equal(await noGPUPage.locator('#graphics-retry').isVisible(),true);
  assert.equal(await noGPUPage.locator('#camera-allow-btn').isDisabled(),true);
  await noGPUPage.locator('#graphics-retry').click();
  await noGPUPage.waitForURL('**/?graphics=low');
  await noGPUPage.waitForFunction(()=>game.gameState==='permission');
  assert.equal(await noGPUPage.locator('#graphics-retry').isVisible(),true);
  await noGPU.close();
  assert.deepEqual(failed, []);
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  console.log(
    'AR_BROWSER_SMOKE_PASS: mobile viewport, 44 animated rigs, preview cache, picked first attacker, delayed upgrade, fake camera, four-corner calibration, local hand model, throw, upgrade, boss, victory, endless, best score, rotation, 4.5x crop, partial reacquisition, off-screen guide, camera denial and cleanup',
  );
} catch (error) {
  const p = browser?.contexts()[0]?.pages()[0];
  if (p)
    console.log(
      await p.evaluate(() => [
        document.body.dataset.state,
        document.getElementById('tracking-message')?.textContent,
        window.game?.surfaceTracker?.points,
      ]),
    );
  throw error;
} finally {
  await browser?.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
