// Trusted service adapter, never bundled into a client. Actor is verified by Edge.
import {createSoloBattle,resolveSoloRound} from '../../../js/solo-battle.mjs';
import {classicNames,classicRarityForId} from './catalogue.mjs';
const code=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const allowed=new Set(['list','cards','invite','accept','decline','cancel','status','hand']);
const hands=new Set(['rock','scissors','paper']);
const reason=(reason='unavailable')=>({ok:false,reason});
function renderCard(s){
 if(!Number.isSafeInteger(s?.card_id)||s.card_id<1||s.card_id>100||!['N','R','SR','SSR'].includes(s.rarity)||!Number.isSafeInteger(s.copies)||s.copies<1||s.copies>100)throw Error('invalid proof');
 return {name:classicNames[s.card_id-1],rarity:s.rarity,baseRarity:classicRarityForId(s.card_id),copies:s.copies}
}
function view(m,uid,serverNow){
 const a=m.a===uid;if(!a&&m.b!==uid)return reason();
 const game=m.game;
 // Only participant-visible combat data after resolution. The pending hand and
 // special selection (own and other) are not returned at all.
 return {ok:true,serverNow,match:{id:m.id,relationship:m.relationship,phase:m.phase,direction:a?'outgoing':'incoming',turn:m.turn,revision:m.revision,
  deadline:m.phase==='playing'||m.phase==='invited'?m.deadline:null,selected:!!(a?m.a_hand:m.b_hand),opponentSelected:!!(a?m.b_hand:m.a_hand),
  own:game?(a?game.player[0]:game.cpu[0]):null,opponent:game?(a?game.cpu[0]:game.player[0]):null,
  lastRound:game?.history.at(-1)??null,winner:!game?.winner?null:(game.winner==='player')===a?'you':'opponent'}};
}
export async function friendDuel(rpc,uid,input){
 if(!input||typeof input!=='object'||Array.isArray(input)||!allowed.has(input.action))return reason('invalid');
 const action=input.action,keys=['action'];
 if(action==='invite')keys.push('relationship','card');
 else if(action!=='list'&&action!=='cards'){keys.push('match');if(action==='accept')keys.push('card');if(action==='hand')keys.push('turn','hand','special');}
 if(Object.keys(input).some(k=>!keys.includes(k))||keys.some(k=>!(k in input)))return reason('invalid');
 if(action==='invite'&&!code.test(input.relationship)||action!=='invite'&&action!=='list'&&action!=='cards'&&!code.test(input.match))return reason('invalid');
 if((action==='accept'||action==='invite')&&(!Number.isSafeInteger(input.card)||input.card<1||input.card>100))return reason('invalid');
 if(action==='hand'&&(!Number.isSafeInteger(input.turn)||input.turn<0||!hands.has(input.hand)||typeof input.special!=='boolean'))return reason('invalid');
 try{
  const call=(act,m=null,extra={})=>rpc({p_uid:uid,p_action:act,p_match:m,p_rel:null,p_card:null,p_turn:null,p_hand:null,p_special:null,p_revision:null,p_game:null,...extra});
  let r=await call(action,input.match??null,{p_rel:input.relationship??null,p_card:input.card??null,p_turn:input.turn??null,p_hand:input.hand??null,p_special:input.special??null});
  if(!r?.ok)return reason(['invalid','not_owned','busy','rate_limited','ended'].includes(r?.reason)?r.reason:'unavailable');
  if(action==='cards')return {ok:true,serverNow:r.server_now,cards:Array.isArray(r.cards)?r.cards.map(x=>{const {name,rarity,copies}=renderCard(x);return {card_id:x.card_id,name,rarity,copies}}):[]};
  if(action==='list')return {ok:true,serverNow:r.server_now,items:Array.isArray(r.items)?r.items.map(x=>({id:x.id,relationship:x.relationship,direction:x.direction,phase:x.phase,deadline:x.deadline})):[]};
  // CAS prevents simultaneous service instances settling the same turn twice.
  // A status retry can resume after Edge/network loss between lock and result.
  for(let i=0;i<3;i++){
    const m=r.match;if(!m||(m.a!==uid&&m.b!==uid))return reason();
    if(m.phase==='init'){
      r=await call('initialize',m.id,{p_revision:m.revision,p_game:createSoloBattle(renderCard(m.a_card),renderCard(m.b_card))});
    }else if(m.phase==='playing'&&m.a_hand&&m.b_hand){
      const game=resolveSoloRound(m.game,m.a_hand,m.b_hand,{special:m.a_special===true,cpuSkill:m.b_special===true});
      r=await call('settle',m.id,{p_revision:m.revision,p_game:game});
    }else return view(m,uid,r.server_now);
    if(!r?.ok)return reason();
  }
  return r?.match?view(r.match,uid,r.server_now):reason();
 }catch{return reason()}
}
