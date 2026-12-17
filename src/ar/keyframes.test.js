import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const ctx=vm.createContext({self:{}});
vm.runInContext(readFileSync(new URL('../../public/table-worker.js',import.meta.url),'utf8')+
'\nself.api={inverse3,project,keyframeQuality,viewDistance,KEYFRAME_LIMIT,Table};',ctx);
const {inverse3,project,keyframeQuality,viewDistance,KEYFRAME_LIMIT,Table}=ctx.self.api;
test('keyframe descriptor coordinates map back to the original reference',()=>{
 const h=[1.3,.12,32,-.04,1.2,21,.0004,-.0003,1];
 const p=[120,80],q=project(inverse3(h),project(h,p));
 assert.ok(Math.hypot(q[0]-p[0],q[1]-p[1])<1e-8);
 assert.equal(inverse3([0,0,0,0,0,0,0,0,0]),null);
});
test('keyframes require strong evidence, bounded storage and a distinct view',()=>{
 assert.equal(keyframeQuality({matches:50,support:.7,residualPx:1}),true);
 assert.equal(keyframeQuality({matches:20,support:.7,residualPx:1}),false);
 assert.equal(keyframeQuality({matches:50,support:.2,residualPx:1}),false);
 assert.equal(keyframeQuality({matches:50,support:.7,residualPx:2}),false);
 assert.equal(KEYFRAME_LIMIT,3);
 assert.ok(viewDistance([0,.2],[0,.21])<.12);
});
test('a learned reference cannot bypass original image verification after loss',()=>{
 const t=Object.assign(Object.create(Table.prototype),{keyframes:[{}],keyCursor:0,
  previous:null,stableFrames:5, predict:()=>null,recognize:()=>[1],
  verify:()=>null,rememberKeyframe:()=>assert.fail('unverified frame must not be learned')});
 assert.equal(t.track({}),null);assert.equal(t.stableFrames,0);
});
