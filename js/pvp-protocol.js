/* MUSHIVERSE PvP wire protocol v1. Pure validation; no client-authoritative damage. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.MushiversePvpProtocol=Object.freeze(api);
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const MOVES=Object.freeze(['rock','paper','scissors']);
  const MODES=Object.freeze(['friend','random']);
  const ROUND_SECONDS=10;
  function isMove(move){return MOVES.includes(move);}
  function isMode(mode){return MODES.includes(mode);}
  function validRoomCode(code){return typeof code==='string'&&/^[A-HJ-NP-Z2-9]{6}$/.test(code);}
  function normalizeRoomCode(code){return typeof code==='string'?code.trim().toUpperCase().replace(/[ -]/g,''):'';}
  function outcome(a,b){
    if(!isMove(a)||!isMove(b))throw new TypeError('Invalid move');
    if(a===b)return 'draw';
    return (a==='rock'&&b==='scissors')||(a==='paper'&&b==='rock')||(a==='scissors'&&b==='paper')?'win':'lose';
  }
  function validSelection(payload){
    return !!payload&&typeof payload==='object'&&Number.isSafeInteger(payload.round)&&payload.round>=1&&
      isMove(payload.move)&&typeof payload.matchId==='string'&&/^[0-9a-f-]{36}$/i.test(payload.matchId);
  }
  // This module must NEVER compute rewards, debit coins, assign damage or declare a match winner.
  // Server must authenticate both participants, enforce one move per round and a 10s deadline,
  // keep opponent moves private until both are locked/deadline expires, and settle atomically.
  return Object.freeze({MOVES,MODES,ROUND_SECONDS,isMove,isMode,validRoomCode,normalizeRoomCode,outcome,validSelection});
});
