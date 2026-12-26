// Offline protocol candidate only: not a deployed API or a browser simulation.
// Authoritative service must supply participants, owned catalogue snapshots, clock,
// accepted friendship validation, and one transaction/CAS per version.
import {createSoloBattle,resolveSoloRound,SOLO_TURN_MS} from '../../js/solo-battle.mjs';
const hands=new Set(['rock','scissors','paper']);
const clone=x=>structuredClone(x);
function actor(state,id){return state.players.indexOf(id)}
export function newMatch({id,players,cards,now}){
 if(!Array.isArray(players)||players.length!==2||!players.every(p=>typeof p==='string'&&p)||players[0]===players[1]||!Array.isArray(cards)||cards.length!==2||!Number.isSafeInteger(now)||!id)throw Error('invalid match');
 return {id,players:[...players],version:0,game:createSoloBattle(cards[0],cards[1]),phase:'playing',deadline:now+SOLO_TURN_MS,choices:[null,null]};
}
export function submit(state,{uid,turn,hand,special=false,now}){
 const slot=actor(state,uid);
 if(slot<0||state.phase!=='playing'||turn!==state.game.turn||!hands.has(hand)||typeof special!=='boolean'||!Number.isSafeInteger(now)||now>=state.deadline||state.choices[slot])return state;
 const next=clone(state);next.version++;next.choices[slot]={hand,special};
 if(next.choices.every(Boolean)){
  const [a,b]=next.choices;next.game=resolveSoloRound(next.game,a.hand,b.hand,{special:a.special,cpuSkill:b.special});
  next.choices=[null,null];
  if(next.game.winner){next.phase='finished';next.deadline=null;}
  else next.deadline=now+SOLO_TURN_MS;
 }
 return next;
}
export function expire(state,now){
 if(state.phase!=='playing'||!Number.isSafeInteger(now)||now<state.deadline)return state;
 // Pending policy decision: abort as no contest; no fake HP0 result or reward.
 return {...state,version:state.version+1,phase:'expired',deadline:null,choices:[null,null]};
}
export function view(state,uid){
 const slot=actor(state,uid);if(slot<0)return null;
 const left=state.game.player[0],right=state.game.cpu[0];
 return clone({id:state.id,version:state.version,phase:state.phase,deadline:state.deadline,turn:state.game.turn,own:slot===0?left:right,opponent:slot===0?right:left,selected:!!state.choices[slot],opponentSelected:!!state.choices[1-slot],lastRound:state.game.history.at(-1)??null,winner:state.game.winner===null?null:(state.game.winner==='player')===(slot===0)?'you':'opponent'});
}
