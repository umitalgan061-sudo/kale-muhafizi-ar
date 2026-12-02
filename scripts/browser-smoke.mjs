import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
const server=await preview({preview:{host:'127.0.0.1',port:4173,strictPort:true}});
let browser;
try{
  browser=await chromium.launch({headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,permissions:['camera']});
  const page=await context.newPage();const errors=[];const failed=[];const external=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',r=>{if(r.url().includes('/mediapipe-hands/'))failed.push(r.url());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith('http://127.0.0.1:4173/'))external.push(r.url());});
  await page.goto('http://127.0.0.1:4173/');
  await page.waitForFunction(()=>window.game?.gameState==='permission',{},{timeout:30000});
  await page.locator('#practice-btn').click();
  await page.waitForFunction(()=>window.game?.gameState==='playing'&&window.game.enemyManager.spawned>=1);
  assert.equal(await page.locator('#hud').isVisible(),true);
  // New gameplay systems run in a real browser: boss wave, boss bar, combos, VFX buffer, best score.
  const features=await page.evaluate(()=>{
    const g=window.game;g.gameEngine.startWave(5);const em=g.enemyManager;
    for(let i=0;i<em.total;i++){em.spawnTimer=0;em.beforePhysics(.01);}
    const boss=em.enemies.find(e=>e.kind==='boss');const bossBar=!document.getElementById('boss-bar').hidden;
    const grabbed=boss?.grab('probe',boss.position)??null;
    for(const e of em.enemies)e.die();em.update(.01);g.vfx.update(.016);
    return {boss:Boolean(boss),bossBar,grabbed,combo:g.combo.best,particles:g.vfx.alive,best:document.getElementById('best-display').textContent};
  });
  assert.equal(features.boss,true);assert.equal(features.bossBar,true);assert.equal(features.grabbed,false);
  assert.ok(features.combo>=3,'kills chained into a combo');assert.ok(features.particles>0,'death bursts rendered');
  await page.evaluate(()=>window.game.damageCastle(999));
  await page.waitForFunction(()=>window.game.gameState==='gameOver'&&document.getElementById('game-over').classList.contains('visible'));
  assert.equal(await page.locator('#record').isVisible(),true);
  assert.ok(Number(await page.evaluate(()=>localStorage.getItem('kale-muhafizi:best')))>0);
  await page.locator('#menu-btn').click();
  await page.waitForFunction(()=>window.game.gameState==='permission');
  await page.locator('#practice-btn').click();
  await page.waitForFunction(()=>window.game?.gameState==='playing'&&window.game.enemyManager.spawned>=1);
  assert.notEqual(await page.locator('#best-display').textContent(),'0');
  await page.locator('#game-menu-btn').click();
  await page.waitForFunction(()=>window.game.gameState==='permission');
  await page.locator('#camera-allow-btn').click();
  await page.waitForFunction(()=>window.game.gameState==='calibrating'&&window.game.arManager.videoElement.videoWidth>0,{},{timeout:30000});
  for(const [x,y] of [[.12,.32],[.85,.32],[.94,.78],[.06,.78]])await page.touchscreen.tap(x*390,y*844);
  await page.waitForFunction(()=>window.game.gameState==='playing'&&window.game.surfaceTracker.isCalibrated);
  await page.waitForFunction(()=>window.game.enemyManager.spawned>=1);
  assert.ok(await page.evaluate(()=>window.game.arManager.stream.getVideoTracks().some(t=>t.readyState==='live')));
  // Fake camera proves lifecycle, not real hand landmark accuracy. Wait until the local model processed a frame.
  try{
    await page.waitForFunction(()=>window.game.handTracker.completedFrames>0&&window.game.handTracker.tracking,{},{timeout:30000});
  }catch(error){
    const state=await page.evaluate(()=>{const g=window.game,h=g.handTracker;return {handAvailable:g.handAvailable,tracking:h.tracking,busy:h.busy,lastError:h.lastError,completedFrames:h.completedFrames,videoWidth:g.arManager.videoElement.videoWidth};});
    throw new Error('Hand model did not complete a frame: '+JSON.stringify({state,failed,external,errors}),{cause:error});
  }
  await page.locator('#game-menu-btn').click();
  assert.equal(await page.evaluate(()=>window.game.arManager.stream),null);
  assert.equal(await page.evaluate(()=>window.game.handTracker.tracking),false);
  assert.deepEqual(failed,[]);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  console.log('AR_BROWSER_SMOKE_PASS: mobile viewport, fake camera, four-corner calibration, local hand model, practice, boss wave, combos, VFX, best score and cleanup');
}finally{await browser?.close();await new Promise(resolve=>server.httpServer.close(resolve));}
