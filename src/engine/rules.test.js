import test from 'node:test';
import assert from 'node:assert/strict';
import {waveComposition,enemyKind,enemyHealth,waveBonus,comboMultiplier,repairAfterWave,ComboTracker,loadBest,saveBest,isBossWave,COMBO_WINDOW} from './rules.js';

test('waves grow, cap and end with exactly one boss every fifth wave',()=>{
  assert.deepEqual(waveComposition(1),{total:5,interval:1.45,boss:false});
  assert.equal(waveComposition(30).total,70);assert.equal(waveComposition(40).interval,.42);
  for(const w of [5,10,15])assert.equal(isBossWave(w),true);
  for(const w of [1,4,6,9])assert.equal(isBossWave(w),false);
  for(const wave of [1,2,3,5,10]){
    const {total}=waveComposition(wave),kinds=Array.from({length:total},(_,i)=>enemyKind(wave,i,total));
    assert.equal(kinds.filter(k=>k==='boss').length,isBossWave(wave)?1:0);
    if(isBossWave(wave))assert.equal(kinds.at(-1),'boss');
    if(wave<2)assert.ok(kinds.every(k=>k==='grunt'));
  }
});
test('health scales with waves and bosses get tougher per boss wave',()=>{
  assert.equal(enemyHealth('grunt',1),65);assert.ok(enemyHealth('grunt',10)>65);
  assert.equal(enemyHealth('boss',5),420);assert.ok(enemyHealth('boss',10)>enemyHealth('boss',5));
  assert.equal(enemyHealth('unknown',1),65);
});
test('bonuses, combos and repair stay in range',()=>{
  assert.equal(waveBonus(1),100);assert.equal(waveBonus(3,true),450);
  assert.deepEqual([1,2,3,4,10,99].map(comboMultiplier),[1,1,1.25,1.5,3,3]);
  assert.equal(repairAfterWave(95),100);assert.equal(repairAfterWave(40),52);assert.equal(repairAfterWave(-5),12);
});
test('combo chain extends inside the window and resets after it',()=>{
  const c=new ComboTracker();
  assert.equal(c.kill(),1);assert.equal(c.kill(),1);assert.equal(c.kill(),1.25);
  c.update(COMBO_WINDOW-.1);assert.equal(c.kill(),1.5);assert.equal(c.chain,4);
  c.update(COMBO_WINDOW+.01);assert.equal(c.chain,0);assert.equal(c.kill(),1);assert.equal(c.best,4);
});
test('best score survives missing or throwing storage',()=>{
  const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  assert.equal(loadBest(storage),0);
  assert.deepEqual(saveBest(500,storage),{best:500,record:true});
  assert.deepEqual(saveBest(300,storage),{best:500,record:false});
  assert.equal(loadBest(storage),500);
  const broken={getItem(){throw Error('denied');},setItem(){throw Error('denied');}};
  assert.equal(loadBest(broken),0);assert.deepEqual(saveBest(10,broken),{best:10,record:true});
  assert.equal(loadBest(undefined),0);
});
