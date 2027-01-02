// Isolated in-memory friend room state machine. Server-side only; never import into browser.
// Production requires persistent shared storage, authenticated transport and rate limiting.
import { randomBytes, createHmac, timingSafeEqual } from 'node:crypto';
import { normalizePassphrase, createRound, submitHand, revealRound } from './online-battle-protocol.mjs';

const TTL_MS = 15 * 60_000;
const verifier = (key, phrase) => createHmac('sha256', key).update(phrase).digest();
export class FriendRooms {
  #rooms = new Map();
  #key;
  constructor({ key = randomBytes(32) } = {}) {
    if (!Buffer.isBuffer(key) || key.length < 32) throw new Error('server key required');
    this.#key = key;
  }
  create({ hostId, passphrase, now = Date.now() }) {
    if (typeof hostId !== 'string' || !hostId) throw new Error('authenticated host required');
    const phrase = normalizePassphrase(passphrase);
    const id = randomBytes(18).toString('base64url');
    this.#rooms.set(id, { hostId, guestId: null, passHash: verifier(this.#key, phrase), expires: now + TTL_MS, round: null });
    return { roomId: id, expiresAt: now + TTL_MS };
  }
  join({ roomId, guestId, passphrase, now = Date.now() }) {
    if (typeof guestId !== 'string' || !guestId) throw new Error('authenticated guest required');
    const room = this.#rooms.get(roomId);
    if (!room || now >= room.expires) throw new Error('room unavailable');
    if (room.hostId === guestId || room.guestId) throw new Error('room unavailable');
    const hash = verifier(this.#key, normalizePassphrase(passphrase));
    if (!timingSafeEqual(room.passHash, hash)) throw new Error('room unavailable');
    room.guestId = guestId;
    return { roomId, players: [room.hostId, room.guestId] };
  }
  startRound({ roomId, actorId, now = Date.now() }) {
    const room = this.#participant(roomId, actorId);
    if (now >= room.expires || !room.guestId || (room.round && !room.round.resolved)) throw new Error('round unavailable');
    room.round = createRound({ playerIds: [room.hostId, room.guestId], now });
    return { deadline: room.round.deadline };
  }
  commit({ roomId, actorId, hand, now = Date.now() }) {
    const room = this.#participant(roomId, actorId);
    if (now >= room.expires || !room.round) throw new Error('round unavailable');
    const ready = submitHand(room.round, actorId, hand, now);
    return { ready, deadline: room.round.deadline }; // NEVER send opponent hand here
  }
  reveal({ roomId, actorId, now = Date.now() }) {
    const room = this.#participant(roomId, actorId);
    if (now >= room.expires || !room.round) throw new Error('round unavailable');
    if (room.round.resolved) return room.lastReveal;
    room.lastReveal = revealRound(room.round, now);
    return room.lastReveal;
  }
  resume({ roomId, actorId, now = Date.now() }) {
    const room = this.#participant(roomId, actorId);
    if (now >= room.expires) throw new Error('room unavailable');
    const round = room.round;
    return {
      roomId,
      role: actorId === room.hostId ? 'host' : 'guest',
      phase: !room.guestId ? 'waiting' : !round ? 'ready' : round.resolved ? 'revealed' : 'choosing',
      deadline: round?.deadline ?? null,
      committed: !!round && Object.hasOwn(round.hands, actorId),
      result: round?.resolved ? room.lastReveal : null
    };
  }
  cancel({ roomId, actorId }) {
    this.#participant(roomId, actorId);
    this.#rooms.delete(roomId);
  }
  #participant(roomId, actorId) {
    const room = this.#rooms.get(roomId);
    if (!actorId || !room || (room.hostId !== actorId && room.guestId !== actorId)) throw new Error('room unavailable');
    return room;
  }
}
