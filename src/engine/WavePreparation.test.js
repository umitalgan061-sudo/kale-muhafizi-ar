import test from 'node:test';
import assert from 'node:assert/strict';
import {GameEngine} from './GameEngine.js';
function fixture(){
 let starts=0,reset=0;
 const g={gameState:'playing',castleHealth:100,currentWave:1,enemyManager:{reset(){reset++},startWave(){starts++},isWaveComplete:()=>false},uiManager:{updateWave(){},updateEnemyCount(){},showPreparation(){} }};
 const e=new GameEngine(g);
 return {g,e,starts:()=>starts,reset:()=>reset};
}
test('default 15s preparation starts one battle at expiry, not before',()=>{
 const {e,starts}=fixture();
 assert.equal(e.prepareWave(1),true);
 assert.equal(e.prepareWave(1),false);
 e.update(14.9);assert.equal(starts(),0);
 e.update(.1);assert.equal(starts(),1);assert.equal(e.phase,'battle');
 assert.equal(e.ready(),false);e.update(5);assert.equal(starts(),1);
});
test('paused, lost, upgrade and invalid delta do not consume preparation',()=>{
 const {g,e,starts}=fixture();e.prepareWave(2);
 for(const state of ['paused','xr-lost','locating','upgrade']){
  g.gameState=state;e.update(20);assert.equal(e.ready(),false);
 }
 g.gameState='playing';e.update(NaN);e.update(-1);
 assert.equal(e.preparation.remaining,15);assert.equal(starts(),0);
 assert.equal(e.ready(),true);assert.equal(e.ready(),false);assert.equal(starts(),1);
});
test('preparation configuration bounded, applies next wave; reset cancels current countdown',()=>{
 const {e,starts}=fixture();e.prepareWave(1);
 assert.equal(e.setPreparationSeconds(30),true);assert.equal(e.preparation.remaining,15);
 e.reset();e.update(100);assert.equal(starts(),0);
 e.prepareWave(1);assert.equal(e.preparation.remaining,30);
 assert.equal(e.setPreparationSeconds(Infinity),false);assert.equal(e.setPreparationSeconds(0),true);
 assert.equal(e.preparationSeconds,5);
});
