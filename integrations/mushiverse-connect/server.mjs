import readline from 'node:readline';
import {tools,handleTool} from './tools.mjs';
const rl=readline.createInterface({input:process.stdin,terminal:false});
const send=x=>process.stdout.write(JSON.stringify(x)+'\n');
for await(const line of rl){
 let req;
 try{req=JSON.parse(line)}catch{send({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}});continue}
 if(!req||req.jsonrpc!=='2.0'||typeof req.method!=='string'){send({jsonrpc:'2.0',id:req?.id??null,error:{code:-32600,message:'Invalid request'}});continue}
 if(!Object.hasOwn(req,'id'))continue;
 try{
 let result;
 switch(req.method){
 case 'initialize':result={protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'mushiverse-connect',version:'0.1.0'}};break;
 case 'ping':result={};break;
 case 'tools/list':result={tools};break;
 case 'tools/call':result=handleTool(req.params?.name,req.params?.arguments);break;
 default:send({jsonrpc:'2.0',id:req.id,error:{code:-32601,message:'Method not found'}});continue;
 }
 send({jsonrpc:'2.0',id:req.id,result});
 }catch{send({jsonrpc:'2.0',id:req.id,error:{code:-32602,message:'Invalid tool or arguments'}})}
}
