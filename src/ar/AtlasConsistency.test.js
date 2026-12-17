import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const ctx=vm.createContext({self:{}});
vm.runInContext(readFileSync(new URL('../../public/table-worker.js',import.meta.url),'utf8')+'\nself.api={scanSamples,coverageScore,chooseReplacement,poseAgreement};',ctx);
const {scanSamples,coverageScore,chooseReplacement,poseAgreement}=ctx.self.api;
const q=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
test('atlas coverage counts observed patches only, not unobserved space',()=>{
 const samples=scanSamples(q(0,0,600,400));
 assert.equal(samples.length,144);
 assert.equal(coverageScore(samples,[{rootQuad:q(0,0,300,400)}]),72);
 assert.equal(coverageScore(samples,[{rootQuad:q(0,0,600,400)}]),144);
});
test('adaptive replacement retains seed and parent and must add observed coverage',()=>{
 const samples=scanSamples(q(0,0,600,400));
 const seed={id:1,rootQuad:q(0,0,300,400)}, redundant={id:2,rootQuad:q(10,10,120,120)},parent={id:3,rootQuad:q(200,0,100,400)};
 assert.equal(chooseReplacement(samples,[seed,redundant,parent],{rootQuad:q(300,0,300,400)},parent),1);
 const child={...parent,parent:2};assert.equal(chooseReplacement(samples,[seed,redundant,child],{rootQuad:q(300,0,300,400)},child),-1);
 assert.equal(chooseReplacement(samples,[seed,redundant,parent],{rootQuad:q(20,20,50,50)},parent),-1);
});
test('overlap agreement detects drift without far-offscreen corner extrapolation',()=>{
 const samples=scanSamples(q(0,0,600,400),5),a=[1,0,0,0,1,0,0,0,1],b=[1,0,3,0,1,0,0,0,1],bad=[1,0,30,0,1,0,0,0,1];
 assert.equal(poseAgreement(a,b,samples,{cols:640,rows:480}).median,3);
 assert.equal(poseAgreement(a,bad,samples,{cols:640,rows:480}).median,30);
 assert.equal(poseAgreement(a,[1,0,900,0,1,0,0,0,1],samples,{cols:640,rows:480}),null);
});
