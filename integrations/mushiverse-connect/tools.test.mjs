import test from 'node:test';
import assert from 'node:assert/strict';
import {tools,handleTool} from './tools.mjs';
test('prototype declares no live data',()=>{assert.equal(tools.length,1);assert.equal(JSON.parse(handleTool('mushiverse_capabilities').content[0].text).liveData,false)});
test('reject unknown tools and arguments',()=>{assert.throws(()=>handleTool('write_coins'));assert.throws(()=>handleTool('mushiverse_capabilities',{sql:'select 1'}));});
