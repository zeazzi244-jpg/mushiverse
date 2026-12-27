// Transport adapter for an existing authenticated WebSocket server.
// Integration is opt-in: call attachFriendBattleSocket(socket, {authenticate, rooms})
// after verifying the websocket upgrade origin and user session on the host server.
// This module does not start a listener or expose a public endpoint.
import { FriendRooms } from './online-friend-rooms.mjs';
const MAX_MESSAGE_BYTES = 1024;
const allowed = new Set(['friend.create','friend.resume','friend.join','friend.start','friend.hand','friend.cancel']);
export function createFriendBattleGateway({ authenticate, rooms = new FriendRooms(), now = Date.now, schedule = setTimeout } = {}) {
  if (typeof authenticate !== 'function') throw new TypeError('authenticate required');
  const peers = new Map();
  const members = new Map();
  const deadlines = new Map();
  const joinAttempts = new Map();
  const JOIN_WINDOW_MS = 60_000;
  const MAX_JOIN_ATTEMPTS = 5;
  function checkJoinLimit(userId) {
    const current = now();
    const record = joinAttempts.get(userId);
    if (!record || current - record.startedAt >= JOIN_WINDOW_MS) {
      joinAttempts.set(userId, {startedAt:current,count:1});
      return;
    }
    if (record.count >= MAX_JOIN_ATTEMPTS) throw new Error('join rate limited');
    record.count++;
  }
  function clearDeadline(roomId) {
    const handle = deadlines.get(roomId);
    if (handle !== undefined) clearTimeout(handle);
    deadlines.delete(roomId);
  }
  function send(socket, payload) {
    if (socket.readyState === 1) socket.send(JSON.stringify(payload));
  }
  function notify(roomId, payload) {
    for (const socket of members.get(roomId) ?? []) send(socket, payload);
  }
  async function attach(socket, request) {
    // Authenticate server-side; never trust a userId provided in a message.
    const userId = await authenticate(request);
    if (typeof userId !== 'string' || !userId) {
      socket.close(1008, 'unauthorized');
      return false;
    }
    peers.set(socket, { userId, roomId: null, pending: false });
    socket.on('message', async raw => {
      const peer = peers.get(socket);
      if (!peer || peer.pending) return;
      peer.pending = true;
      let requestId = null;
      try {
        const bytes = typeof raw === 'string' ? Buffer.byteLength(raw) : raw.byteLength;
        if (bytes > MAX_MESSAGE_BYTES) throw new Error('message too large');
        const msg = JSON.parse(String(raw));
        if (!msg || typeof msg !== 'object' || Array.isArray(msg) || !allowed.has(msg.type)) throw new Error('invalid action');
        requestId = typeof msg.requestId === 'string' ? msg.requestId.slice(0,64) : null;
        const roomId = peer.roomId;
        if (msg.type === 'friend.create') {
          if (roomId) throw new Error('already in room');
          const result = rooms.create({hostId:userId,passphrase:msg.passphrase,now:now()});
          peer.roomId = result.roomId;
          members.set(result.roomId,new Set([socket]));
          send(socket,{type:'friend.created',requestId,...result});
        } else if (msg.type === 'friend.resume') {
          if (roomId && roomId !== msg.roomId) throw new Error('already in room');
          const snapshot = rooms.resume({roomId:msg.roomId, actorId:userId, now:now()});
          const sockets = members.get(snapshot.roomId);
          if (!sockets) throw new Error('room unavailable');
          for (const previous of sockets) {
            if (previous !== socket && peers.get(previous)?.userId === userId) {
              peers.get(previous).roomId = null;
              sockets.delete(previous);
            }
          }
          sockets.add(socket);
          peer.roomId = snapshot.roomId;
          send(socket, {type:'friend.resumed', requestId, ...snapshot});
        } else if (msg.type === 'friend.join') {
          if (roomId) throw new Error('already in room');
          checkJoinLimit(userId);
          const result = rooms.join({roomId:msg.roomId,guestId:userId,passphrase:msg.passphrase,now:now()});
          peer.roomId = result.roomId;
          members.get(result.roomId)?.add(socket);
          send(socket,{type:'friend.joined',requestId,roomId:result.roomId});
          notify(result.roomId,{type:'friend.ready',players:result.players});
        } else {
          if (!roomId || msg.roomId !== roomId) throw new Error('not in room');
          if (msg.type === 'friend.start') {
            const result=rooms.startRound({roomId,actorId:userId,now:now()});
            notify(roomId,{type:'friend.round',...result});
            clearDeadline(roomId);
            const handle = schedule(() => {
              // A cancelled/replaced timer must never resolve a newer round.
              if (deadlines.get(roomId) !== handle) return;
              deadlines.delete(roomId);
              try {
                const outcome = rooms.reveal({roomId,actorId:userId,now:Math.max(now(),result.deadline)});
                notify(roomId,{type:'friend.reveal',...outcome});
              } catch { /* Round was already resolved or room was cancelled. */ }
            }, Math.max(0,result.deadline-now()));
            deadlines.set(roomId,handle);
          } else if (msg.type === 'friend.hand') {
            const result=rooms.commit({roomId,actorId:userId,hand:msg.hand,now:now()});
            send(socket,{type:'friend.committed',requestId,deadline:result.deadline});
            if (result.ready) {
              const outcome=rooms.reveal({roomId,actorId:userId,now:now()});
              clearDeadline(roomId);
              notify(roomId,{type:'friend.reveal',...outcome});
            }
          } else if (msg.type === 'friend.cancel') {
            rooms.cancel({roomId,actorId:userId});
            clearDeadline(roomId);
            notify(roomId,{type:'friend.closed'});
            for (const member of members.get(roomId) ?? []) {
              const state=peers.get(member); if(state) state.roomId=null;
            }
            members.delete(roomId);
          }
        }
      } catch {
        // Do not leak secret phrases or internal authorization details.
        send(socket,{type:'friend.error',requestId,message:'Request rejected'});
      } finally { peer.pending=false; }
    });
    socket.on('close', () => {
      const peer=peers.get(socket);
      if (peer?.roomId) {
        const room=members.get(peer.roomId);
        room?.delete(socket);
        // Keep room for reconnection grace in a future persistent implementation.
      }
      peers.delete(socket);
    });
    return true;
  }
  return { attach };
}
