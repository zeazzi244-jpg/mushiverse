import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
test('stdio MCP handshake and read-only tool boundary',()=>{
 const requests=[
 {jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'test',version:'1'}}},
 {jsonrpc:'2.0',method:'notifications/initialized'},
 {jsonrpc:'2.0',id:2,method:'tools/list'},
 {jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'mushiverse_capabilities',arguments:{}}},
 {jsonrpc:'2.0',id:4,method:'tools/call',params:{name:'write_coins'}},
 {jsonrpc:'2.0',id:5,method:'tools/call',params:{name:'mushiverse_capabilities',arguments:{sql:'select 1'}}}
 ];
 const run=spawnSync(process.execPath,[new URL('./server.mjs',import.meta.url).pathname],{input:requests.map(x=>JSON.stringify(x)).join('\n')+'\n',encoding:'utf8',timeout:5000});
 assert.equal(run.status,0,run.stderr);
 const responses=run.stdout.trim().split('\n').map(JSON.parse);
 assert.deepEqual(responses.map(x=>x.id),[1,2,3,4,5]);
 assert.equal(responses[0].result.protocolVersion,'2025-03-26');
 assert.deepEqual(responses[1].result.tools.map(x=>x.name),['mushiverse_capabilities']);
 assert.equal(JSON.parse(responses[2].result.content[0].text).liveData,false);
 assert.equal(responses[3].error.code,-32602);
 assert.equal(responses[4].error.code,-32602);
});
