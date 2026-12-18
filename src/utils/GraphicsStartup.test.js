import test from 'node:test';
import assert from 'node:assert/strict';
import {createGraphicsRenderer} from './GraphicsStartup.js';
test('normal renderer failure retries once with bounded low-power settings',()=>{
 const tried=[],renderer={};
 const result=createGraphicsRenderer(opts=>{tried.push(opts);if(opts.antialias)throw Error('GPU');return renderer;});
 assert.equal(result.renderer,renderer);assert.equal(result.lowPower,true);
 assert.equal(tried.length,2);assert.equal(tried[1].powerPreference,'low-power');
});
test('normal success does not allocate another renderer; low graphics is explicit',()=>{
 let attempts=0;
 assert.equal(createGraphicsRenderer(()=>{attempts++;return {};}).lowPower,false);
 assert.equal(attempts,1);
 assert.equal(createGraphicsRenderer(opts=>{assert.equal(opts.antialias,false);return {};},{lowPower:true}).lowPower,true);
});
test('unsupported GPU terminates rather than looping or inventing a renderer',()=>{
 let attempts=0;
 assert.throws(()=>createGraphicsRenderer(()=>{attempts++;throw Error('unsupported');}),/WebGL 2/);
 assert.equal(attempts,2);
});
