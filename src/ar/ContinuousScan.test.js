import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {TableLock} from './TableLock.js';
const ctx=vm.createContext({self:{}});
vm.runInContext(readFileSync(new URL('../../public/table-worker.js',import.meta.url),'utf8')+'\nself.scanApi={insideScanQuad,PlanarScan};',ctx);
const {insideScanQuad,PlanarScan}=ctx.self.scanApi;
test('post-selection refinement cannot learn outside confirmed surface boundary',()=>{
 const q=[[0,0],[600,0],[600,400],[0,400]];
 assert.equal(insideScanQuad([200,200],q,4),true);
 assert.equal(insideScanQuad([1,100],q,4),false);
 assert.equal(insideScanQuad([700,100],q,4),false);
 const scan=new PlanarScan();scan.corners=q;scan.finished=true;
 assert.equal(scan.tiles.length,0);
});
test('verified camera map survives an unrenderable projection without resuming simulation',()=>{
 const old=globalThis.document;globalThis.document={hidden:false,getElementById:()=>({textContent:''})};
 let paused=0,resumed=0,verified=0;
 const g={gameState:'playing',surfaceTracker:{updatePose:()=>false},lockLost(){paused++;this.gameState='locating';},
  lockFound(){resumed++},diagnostics:{verified(){verified++},lost(){assert.fail('valid map should not be lost');}}};
 const lock=Object.assign(Object.create(TableLock.prototype),{game:g,active:true,lastSent:performance.now(),inFlightAt:performance.now(),streak:0,mapStreak:1});
 try{
  lock.receive({type:'pose',points:[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}]});
  assert.equal(lock.mapTracked,true);assert.equal(lock.projectionValid,false);assert.equal(verified,1);assert.equal(paused,1);assert.equal(resumed,0);
 }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
test('viewport refresh keeps live scan map and accepted corner count',()=>{
 const t=Object.assign(Object.create(TableLock.prototype),{scanCount:3,scanTiles:2,epoch:7,busy:false,lastTime:3,lastSent:4});
 t.refreshScan();assert.equal(t.scanCount,3);assert.equal(t.scanTiles,2);assert.equal(t.epoch,7);assert.equal(t.lastTime,-1);
});
