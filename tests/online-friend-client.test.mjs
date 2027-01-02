import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { FriendBattleClient, ONLINE_BATTLE_MODES } from '../js/online-friend-client.mjs';
class Socket extends EventEmitter {
 readyState=1; sent=[];
 addEventListener(type,fn){this.on(type,fn);}
 send(payload){this.sent.push(JSON.parse(payload));}
 receive(payload){this.emit('message',{data:JSON.stringify(payload)});}
}
test('client offers exactly three modes',()=>assert.deepEqual(ONLINE_BATTLE_MODES.map(x=>x.id),['cpu','ranked','friend']));
test('friend client creates and joins with free-form passphrase',()=>{
 const socket=new Socket(),events=[];
 const client=new FriendBattleClient({socket,onEvent:e=>events.push(e)});
 client.create('むし最強!');
 assert.equal(socket.sent[0].passphrase,'むし最強!');
 const roomId='abcdefghijklmnopqrstuvwx';
 socket.receive({type:'friend.created',roomId});
 assert.equal(client.roomId,roomId);
 client.start(); client.choose('rock');
 assert.deepEqual(socket.sent.slice(1).map(x=>x.type),['friend.start','friend.hand']);
 assert.throws(()=>client.choose('invalid'),/invalid hand/);
 socket.receive({type:'friend.reveal',winner:1});
 assert.equal(events.at(-1).winner,1);
 client.cancel(); assert.equal(socket.sent.at(-1).type,'friend.cancel');
 socket.receive({type:'friend.closed'});assert.equal(client.roomId,null);
});
test('client refuses disconnected socket',()=>{
 const socket=new Socket();socket.readyState=3;
 const client=new FriendBattleClient({socket});
 assert.throws(()=>client.create('abc'),/接続/);
});
