// Isolated, untimed walkthrough. This module has no inventory, wallet or XP access.
import {compareHands} from './battle-modes-engine.mjs';
export const tutorialStorageKey=owner=>'mushiverse-solo-tutorial-v1:'+(typeof owner==='string'&&owner?'user:'+owner:'guest');
export function tutorialSeen(storage,owner){
 try{return storage.getItem(tutorialStorageKey(owner))==='done';}catch{return false;}
}
export function markTutorialSeen(storage,owner){
 try{storage.setItem(tutorialStorageKey(owner),'done');return true;}catch{return false;}
}
// Persist completion only after the optional invitation has been resolved or skipped.
// This helper does not touch the user's card inventory or wallet.
export function completeTutorial(storage,owner,state){
 if(state?.step!=='done')return false;
 return markTutorialSeen(storage,owner);
}
export function newTutorial(){return {step:'choose',sample:null,feedback:'',hp:100};}
export function tutorialAction(state,action,value){
 if(state.step==='choose'&&action==='choose'&&Number.isInteger(value)&&value>=0&&value<2)
  return {...state,step:'hand',sample:value,feedback:'',hp:100};
 if(state.step==='hand'&&action==='hand'&&['rock','scissors','paper'].includes(value)){
  if(compareHands(value,'rock')===1)return {...state,step:'skill',feedback:'won',hp:80};
  return {...state,feedback:value==='rock'?'tie':'lost'};
 }
 if(state.step==='skill'&&action==='skill')return {...state,step:'finish',feedback:'special',hp:50};
 // Invitation is optional. This state machine never grants currency or trusts a client-side claim.
 if(state.step==='finish'&&action==='continue')return {...state,step:'invite',feedback:''};
 if(state.step==='invite'&&action==='skip')return {...state,step:'done',feedback:'skipped'};
 // The server owns referral validation and rewards. Never mark success from typed input.
 if(state.step==='invite'&&action==='submit'&&typeof value==='string'&&value.trim())
  return {...state,step:'invite-pending',feedback:'checking'};
 if(state.step==='invite-pending'&&action==='verified'&&value===true)
  return {...state,step:'done',feedback:'verified'};
 if(state.step==='invite-pending'&&action==='rejected')
  return {...state,step:'invite',feedback:'rejected'};
 if(state.step==='invite-pending'&&action==='skip')return {...state,step:'done',feedback:'skipped'};
 return state;
}

// Developer preview is a fresh, reward-free walkthrough. Never call the
// first_partner_v1 RPC, mark the real tutorial complete, or grant assets.
export function createTutorialPreview(){
 let state=newTutorial();
 return {
  snapshot:()=>({...state}),
  dispatch:(action,value)=>{
   state=tutorialAction(state,action,value);
   return {...state};
  },
  restart:()=>{
   state=newTutorial();
   return {...state};
  }
 };
}
