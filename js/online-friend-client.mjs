// Browser client for the opt-in friend battle WebSocket gateway.
// Authentication is supplied by the existing application; never embed secrets.
import { normalizePassphrase, validateHand } from './online-battle-protocol.mjs';
export const ONLINE_BATTLE_MODES = Object.freeze([
  { id:'cpu', label:'CPUバトル', description:'コンピューターと練習' },
  { id:'ranked', label:'ランクマッチ', description:'世界のプレイヤーと対戦' },
  { id:'friend', label:'フレンド勝負', description:'合言葉で友達と対戦' }
]);
export class FriendBattleClient {
  #socket; #onEvent; #roomId=null;
  constructor({ socket, onEvent = () => {} }) {
    if (!socket || typeof socket.send !== 'function' || typeof socket.addEventListener !== 'function')
      throw new TypeError('WebSocket required');
    this.#socket=socket;
    this.#onEvent=onEvent;
    socket.addEventListener('message', event => {
      let message;
      try { message=JSON.parse(event.data); } catch { return; }
      if (!message || typeof message.type !== 'string' || !message.type.startsWith('friend.')) return;
      if (message.type==='friend.created' || message.type==='friend.joined' || message.type==='friend.resumed') this.#roomId=message.roomId;
      if (message.type==='friend.closed') this.#roomId=null;
      this.#onEvent(message);
    });
  }
  get roomId() { return this.#roomId; }
  #send(message) {
    if (this.#socket.readyState !== 1) throw new Error('対戦サーバーに接続されていません');
    this.#socket.send(JSON.stringify(message));
  }
  create(passphrase) { this.#send({type:'friend.create',passphrase:normalizePassphrase(passphrase)}); }
  join(roomId,passphrase) {
    if (typeof roomId!=='string' || !/^[a-zA-Z0-9_-]{24}$/.test(roomId)) throw new Error('部屋IDが正しくありません');
    this.#send({type:'friend.join',roomId,passphrase:normalizePassphrase(passphrase)});
  }
  resume(roomId) { this.#send({type:'friend.resume',roomId}); }
  start() { if (!this.#roomId) throw new Error('部屋がありません'); this.#send({type:'friend.start',roomId:this.#roomId}); }
  choose(hand) { if (!this.#roomId) throw new Error('部屋がありません'); this.#send({type:'friend.hand',roomId:this.#roomId,hand:validateHand(hand)}); }
  cancel() { if (this.#roomId) this.#send({type:'friend.cancel',roomId:this.#roomId}); }
}
