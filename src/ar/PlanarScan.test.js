import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const ctx=vm.createContext({self:{}});
vm.runInContext(readFileSync(new URL('../../public/table-worker.js',import.meta.url),'utf8')+'\nself.scanApi={mul3,project,inverse3,scanQuad,tileQuad,SCAN_TILES};',ctx);
const {mul3,project,inverse3,scanQuad,tileQuad,SCAN_TILES}=ctx.self.scanApi;
test('different camera frames map selected physical corners into one planar reference',()=>{
 const a=[1,0,120,0,1,-35,0,0,1],b=[1.2,.1,-80,0,1.1,40,.0001,0,1];
 const corners=[[20,30],[820,30],[820,600],[20,600]];
 const transforms=[a,b,mul3(a,b),a];
 const restored=corners.map((p,i)=>project(inverse3(transforms[i]),project(transforms[i],p)));
 assert.ok(restored.every((p,i)=>Math.hypot(p[0]-corners[i][0],p[1]-corners[i][1])<1e-8));
 assert.equal(scanQuad(restored),true);
 assert.equal(scanQuad([corners[0],corners[2],corners[1],corners[3]]),false);
 assert.equal(SCAN_TILES,6);
});
test('seed tile stays inside visible image and avoids degenerate edge selection',()=>{
 const q=tileQuad({cols:300,rows:640},[20,180]);
 assert.ok(q.every(([x,y])=>x>=0&&x<300&&y>=0&&y<640));
 assert.equal(tileQuad({cols:300,rows:640},[295,630]),null);
});
