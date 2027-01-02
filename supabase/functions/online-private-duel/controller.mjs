// Supabase Edge trusted controller. Raw pending picks never leave this module.
import {createSoloBattle,resolveSoloRound} from '../../../js/solo-battle.mjs';
import {classicNames,classicRarityForId} from '../friend-duel/catalogue.mjs';
import {extendedSpecies} from './regular-catalogue.mjs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const hands=new Set(['rock','scissors','paper']);
const reason=(reason='unavailable')=>({ok:false,reason});
function card(s,extended=false){
 if(!Number.isSafeInteger(s?.card_id)||s.card_id<1||s.card_id>(extended?400:100)||!['N','R','SR','SSR'].includes(s.rarity)||!Number.isSafeInteger(s.copies)||s.copies<1||s.copies>100)throw Error('invalid proof');
 if(s.card_id>100){
  const [name,baseRarity]=extendedSpecies[s.card_id-101];
  return {name,rarity:s.rarity,baseRarity,copies:s.copies};
 }
 return {name:classicNames[s.card_id-1],rarity:s.rarity,baseRarity:classicRarityForId(s.card_id),copies:s.copies};
}
function view(m,uid,serverNow,readyCheck=null,roundStartsAt=null,extendedRoster=false){
 const a=m.a===uid;if(!a&&m.b!==uid)return reason();
 const g=m.game??(readyCheck?createSoloBattle(card(m.a_card,extendedRoster),card(m.b_card,extendedRoster)):null);
 return {ok:true,serverNow,match:{id:m.id,mode:'private',seat:a?'a':'b',phase:m.status,turn:m.attempt_no-1,resolvedTurns:m.turn,revision:m.revision,
  deadline:m.status==='playing'?m.round_deadline:null,
  ...(m.status==='playing'&&typeof roundStartsAt==='string'&&Number.isFinite(Date.parse(roundStartsAt))?{roundStartsAt}:{}),
  ...(readyCheck?{readyCheck:{selfReady:a?readyCheck.a_ready:readyCheck.b_ready,opponentReady:a?readyCheck.b_ready:readyCheck.a_ready,startsAt:readyCheck.starts_at}}:{}),
  reconnectDeadline:m.status==='playing'?m.reconnect_deadline:null,awaitingReconnect:m.status==='playing'&&m.paused_for!==null?(m.paused_for===uid?'you':'opponent'):null,
  selected:!!(a?m.a_hand:m.b_hand),opponentSelected:!!(a?m.b_hand:m.a_hand),
  own:g?(a?g.player[0]:g.cpu[0]):null,opponent:g?(a?g.cpu[0]:g.player[0]):null,
  lastRound:g?.history.at(-1)??null,
  winner:m.status==='finished'?(m.disconnect_winner?(m.disconnect_winner===uid?'you':'opponent'):g?.winner?((g.winner==='player')===a?'you':'opponent'):null):null,
  finishReason:m.status==='finished'?(m.disconnect_winner?'disconnect':'ko'):m.status==='expired'?'no_contest':null}};
}
export async function privateDuel(rpc,uid,input,{readyHandshake=false,rankTiming=false,extendedRoster=false}={}){
 if(!uuid.test(uid)||!input||typeof input!=='object'||Array.isArray(input)||!['status','heartbeat','claim_disconnect','hand',...(readyHandshake?['ready']:[])].includes(input.action)||typeof input.match!=='string'||!uuid.test(input.match))return reason('invalid');
 const action=input.action,keys=action==='hand'?['action','match','turn','hand','special']:['action','match'];
 if(Object.keys(input).some(k=>!keys.includes(k))||keys.some(k=>!(k in input)))return reason('invalid');
 if(action==='hand'&&(!Number.isSafeInteger(input.turn)||input.turn<0||!hands.has(input.hand)||typeof input.special!=='boolean'))return reason('invalid');
 try{
  const call=(act,extra={})=>rpc({p_uid:uid,p_action:act,p_match:input.match,p_turn:null,p_hand:null,p_special:null,p_revision:null,p_game:null,...extra});
  let r=await call(action,{p_turn:input.turn??null,p_hand:input.hand??null,p_special:input.special??null});
  for(let i=0;i<4;i++){
   if(!r?.ok)return reason(['invalid','ended'].includes(r?.reason)?r.reason:'unavailable');
   const m=r.match;if(!m||(m.a!==uid&&m.b!==uid))return reason();
   if(m.status==='ready'){
    if(readyHandshake){
     const c=r.ready_check;
     if(!c||typeof c.a_ready!=='boolean'||typeof c.b_ready!=='boolean'||
       ((c.a_ready&&c.b_ready)?!Number.isFinite(Date.parse(c.starts_at)):c.starts_at!==null)||
       !Number.isFinite(Date.parse(r.server_now)))return reason();
     if(!c.a_ready||!c.b_ready||Date.parse(r.server_now)<Date.parse(c.starts_at))return view(m,uid,r.server_now,c,null,extendedRoster);
    }
    r=await call('initialize',{p_revision:m.revision,p_game:createSoloBattle(card(m.a_card,extendedRoster),card(m.b_card,extendedRoster))});
   }else if(m.status==='playing'&&!m.paused_for&&m.a_hand&&m.b_hand){
    const game=resolveSoloRound(m.game,m.a_hand,m.b_hand,{special:m.a_special===true,cpuSkill:m.b_special===true});
    r=await call('settle',{p_revision:m.revision,p_game:game});
   }else return view(m,uid,r.server_now,null,(readyHandshake||rankTiming)?r.round_starts_at:null);
  }
  return r?.ok&&r.match&&(!readyHandshake||r.match.status!=='ready')?view(r.match,uid,r.server_now,null,(readyHandshake||rankTiming)?r.round_starts_at:null):reason();
 }catch{return reason()}
}
