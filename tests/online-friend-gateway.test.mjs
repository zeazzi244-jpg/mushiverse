import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createFriendBattleGateway } from '../js/online-friend-gateway.mjs';
class FakeSocket extends EventEmitter {
 readyState=1; sent=[]; closed=false;
 send(s){this.sent.push(JSON.parse(s));}
 close(){this.closed=true;}
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('authenticated two-socket friend match does not reveal early',async()=>{
 const gateway=createFriendBattleGateway({authenticate:async request=>request.userId,now:()=>100});
 const host=new FakeSocket(), guest=new FakeSocket();
 await gateway.attach(host,{userId:'host'});
 await gateway.attach(guest,{userId:'guest'});
 host.emit('message',JSON.stringify({type:'friend.create',passphrase:'むしバース'}));
 await flush();
 const roomId=host.sent.find(m=>m.type==='friend.created').roomId;
 guest.emit('message',JSON.stringify({type:'friend.join',roomId,passphrase:'むしバース'}));
 await flush();
 host.emit('message',JSON.stringify({type:'friend.start',roomId}));
 await flush();
 host.emit('message',JSON.stringify({type:'friend.hand',roomId,hand:'rock'}));
 await flush();
 assert.equal(guest.sent.some(m=>m.type==='friend.reveal'),false);
 guest.emit('message',JSON.stringify({type:'friend.hand',roomId,hand:'scissors'}));
 await flush();
 assert.equal(host.sent.find(m=>m.type==='friend.reveal').winner,1);
 assert.equal(guest.sent.find(m=>m.type==='friend.reveal').winner,1);
});
test('unauthenticated socket denied and outsider cannot control room',async()=>{
 const gateway=createFriendBattleGateway({authenticate:async req=>req.userId});
 const denied=new FakeSocket();
 assert.equal(await gateway.attach(denied,{}),false);
 assert.equal(denied.closed,true);
 const outsider=new FakeSocket();
 await gateway.attach(outsider,{userId:'outsider'});
 outsider.emit('message',JSON.stringify({type:'friend.start',roomId:'not-a-room'}));
 await flush();
 assert.equal(outsider.sent.at(-1).type,'friend.error');
});

test('ten-second deadline reveals timeout even if guest never chooses',async()=>{
 let scheduled;
 const gateway=createFriendBattleGateway({
  authenticate:async request=>request.userId,
  now:()=>100,
  schedule:(fn,delay)=>{assert.equal(delay,10000);scheduled=fn;return {unref(){}};}
 });
 const host=new FakeSocket(),guest=new FakeSocket();
 await gateway.attach(host,{userId:'host'});
 await gateway.attach(guest,{userId:'guest'});
 host.emit('message',JSON.stringify({type:'friend.create',passphrase:'test'}));
 await flush();
 const roomId=host.sent.find(m=>m.type==='friend.created').roomId;
 guest.emit('message',JSON.stringify({type:'friend.join',roomId,passphrase:'test'}));
 await flush();
 host.emit('message',JSON.stringify({type:'friend.start',roomId}));
 await flush();
 host.emit('message',JSON.stringify({type:'friend.hand',roomId,hand:'rock'}));
 await flush();
 assert.equal(host.sent.some(m=>m.type==='friend.reveal'),false);
 scheduled();
 assert.equal(host.sent.find(m=>m.type==='friend.reveal').timedOut,true);
 assert.equal(guest.sent.find(m=>m.type==='friend.reveal').timedOut,true);
});

test('friend room join attempts are throttled for each authenticated player',async()=>{
 const gateway=createFriendBattleGateway({authenticate:async request=>request.userId,now:()=>100});
 const host=new FakeSocket(),attacker=new FakeSocket();
 await gateway.attach(host,{userId:'host'});
 await gateway.attach(attacker,{userId:'attacker'});
 host.emit('message',JSON.stringify({type:'friend.create',passphrase:'private'}));
 await flush();
 const roomId=host.sent.find(m=>m.type==='friend.created').roomId;
 for(let i=0;i<5;i++){
  attacker.emit('message',JSON.stringify({type:'friend.join',roomId,passphrase:'wrong'}));
  await flush();
 }
 attacker.emit('message',JSON.stringify({type:'friend.join',roomId,passphrase:'private'}));
 await flush();
 assert.equal(attacker.sent.at(-1).type,'friend.error');
 assert.equal(attacker.sent.some(m=>m.type==='friend.joined'),false);
});

test('a replacement connection resumes the committed turn and receives the same reveal', async () => {
  const gateway = createFriendBattleGateway({authenticate: async id => id, now: () => 100});
  const host = new FakeSocket(), guest = new FakeSocket(), replacement = new FakeSocket();
  const action = (socket, type, fields = {}) => socket.emit('message', JSON.stringify({type, ...fields}));
  await gateway.attach(host, 'host');
  await gateway.attach(guest, 'guest');
  action(host, 'friend.create', {passphrase:'甲虫の森'});
  const {roomId} = host.sent.at(-1);
  action(guest, 'friend.join', {roomId, passphrase:'甲虫の森'});
  action(host, 'friend.start', {roomId});
  action(host, 'friend.hand', {roomId, hand:'rock'});
  host.emit('close');
  await gateway.attach(replacement, 'host');
  action(replacement, 'friend.resume', {roomId});
  assert.equal(replacement.sent.at(-1).committed, true);
  assert.equal(replacement.sent.at(-1).result, null);
  action(replacement, 'friend.hand', {roomId, hand:'paper'});
  assert.equal(replacement.sent.at(-1).type, 'friend.error');
  action(guest, 'friend.hand', {roomId, hand:'scissors'});
  const reveal = replacement.sent.at(-1);
  assert.equal(reveal.type, 'friend.reveal');
  action(replacement, 'friend.resume', {roomId});
  assert.deepEqual(replacement.sent.at(-1).result.hands, reveal.hands);
});

test('stale timeout from previous round cannot reveal a newer round', async () => {
 let clock=100;
 const callbacks=[];
 const gateway=createFriendBattleGateway({
  authenticate:async req=>req.userId,now:()=>clock,
  schedule:fn=>{callbacks.push(fn);return {unref(){}};}
 });
 const host=new FakeSocket(),guest=new FakeSocket();
 await gateway.attach(host,{userId:'host'});
 await gateway.attach(guest,{userId:'guest'});
 const send=async (socket,type,fields={})=>{
  socket.emit('message',JSON.stringify({type,...fields}));
  await flush();
 };
 await send(host,'friend.create',{passphrase:'甲虫'});
 const roomId=host.sent.find(m=>m.type==='friend.created').roomId;
 await send(guest,'friend.join',{roomId,passphrase:'甲虫'});
 await send(host,'friend.start',{roomId});
 await send(host,'friend.hand',{roomId,hand:'rock'});
 await send(guest,'friend.hand',{roomId,hand:'scissors'});
 clock=200;
 await send(host,'friend.start',{roomId});
 const revealsBefore=host.sent.filter(m=>m.type==='friend.reveal').length;
 callbacks[0]();
 assert.equal(host.sent.filter(m=>m.type==='friend.reveal').length,revealsBefore);
 await send(host,'friend.hand',{roomId,hand:'paper'});
 await send(guest,'friend.hand',{roomId,hand:'rock'});
 assert.equal(host.sent.filter(m=>m.type==='friend.reveal').length,revealsBefore+1);
});
