import test from 'node:test';
import assert from 'node:assert/strict';
import { FriendRooms } from '../js/online-friend-rooms.mjs';
test('private room joins with Japanese phrase, one guest only', () => {
 const rooms = new FriendRooms();
 const {roomId} = rooms.create({hostId:'host',passphrase:'カブト最強',now:0});
 assert.throws(()=>rooms.join({roomId,guestId:'guest',passphrase:'wrong',now:1}),/unavailable/);
 assert.deepEqual(rooms.join({roomId,guestId:'guest',passphrase:'カブト最強',now:1}).players,['host','guest']);
 assert.throws(()=>rooms.join({roomId,guestId:'third',passphrase:'カブト最強',now:2}),/unavailable/);
 rooms.startRound({roomId,actorId:'host',now:10});
 assert.deepEqual(rooms.commit({roomId,actorId:'host',hand:'rock',now:11}),{ready:false,deadline:10010});
 assert.throws(()=>rooms.reveal({roomId,actorId:'guest',now:12}),/hidden/);
 assert.equal(rooms.commit({roomId,actorId:'guest',hand:'scissors',now:13}).ready,true);
 assert.equal(rooms.reveal({roomId,actorId:'host',now:13}).winner,1);
 assert.throws(()=>rooms.commit({roomId,actorId:'host',hand:'paper',now:14}),/resolved/);
});
test('room IDs distinguish same phrase and expire', () => {
 const rooms=new FriendRooms();
 const a=rooms.create({hostId:'a',passphrase:'1234',now:0});
 const b=rooms.create({hostId:'b',passphrase:'1234',now:0});
 assert.notEqual(a.roomId,b.roomId);
 assert.throws(()=>rooms.join({roomId:a.roomId,guestId:'c',passphrase:'1234',now:900000}),/unavailable/);
 assert.throws(()=>rooms.startRound({roomId:b.roomId,actorId:'stranger',now:1}),/unavailable/);
});

test('both players can read the same resolved result without resolving twice', () => {
 const rooms = new FriendRooms();
 const {roomId} = rooms.create({hostId:'host',passphrase:'自由な合言葉',now:0});
 rooms.join({roomId,guestId:'guest',passphrase:'自由な合言葉',now:1});
 rooms.startRound({roomId,actorId:'host',now:2});
 rooms.commit({roomId,actorId:'host',hand:'paper',now:3});
 rooms.commit({roomId,actorId:'guest',hand:'rock',now:4});
 const first = rooms.reveal({roomId,actorId:'host',now:4});
 assert.equal(first.winner,1);
 assert.deepEqual(rooms.reveal({roomId,actorId:'guest',now:5}),first);
 assert.deepEqual(rooms.resume({roomId,actorId:'guest',now:6}).result,first);
});
test('expired room rejects new round and hand commits', () => {
 const rooms = new FriendRooms();
 const {roomId} = rooms.create({hostId:'host',passphrase:'test',now:0});
 rooms.join({roomId,guestId:'guest',passphrase:'test',now:1});
 assert.throws(()=>rooms.startRound({roomId,actorId:'host',now:900000}),/unavailable/);
 rooms.startRound({roomId,actorId:'host',now:2});
 assert.throws(()=>rooms.commit({roomId,actorId:'host',hand:'rock',now:900000}),/unavailable/);
 assert.throws(()=>rooms.reveal({roomId,actorId:'guest',now:900000}),/unavailable/);
});
