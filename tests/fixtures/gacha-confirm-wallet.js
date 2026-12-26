// Offline wallet fixture for actual gacha UI. Never included in the release bundle.
(() => {
 'use strict';
 const initial=()=>({free:24,paid:0,history:[],spent:0});
 const qa={owner:'gacha-role-a',wallets:{'gacha-role-a':initial(),'gacha-role-b':initial()},
  summaryMode:'absent',summaries:{},rarity:'SSR',events:[],actions:[],nextEdition:1,replayNext:false,loseNext:false,blockStatus:false,delayNext:false,release:null};
 window.qaGacha=qa;
 for(const event of ['mushiverse:gacha-confirmed-high-rarity','mushiverse:rarity-reveal','mushiverse:gacha-audio-start','mushiverse:gacha-audio-close']){
  document.addEventListener(event,e=>qa.events.push({type:event,detail:e.detail??null,at:Date.now()}));
 }
 window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'ios',Plugins:{
  MushiverseCoins:{async openShop(){throw Error('Shop must not open in offline gacha QA')},async closeShop(){},async addListener(){return {remove(){}}}},
  MushiverseHaptics:{async impact(){}},MushiverseAuthStorage:{async readSession(){return{state:'missing'}},async storeSession(){},async forgetSession(){}}
 }};
 const wallet=()=>qa.wallets[qa.owner];
 const amounts=(w)=>({balance:w.free+w.paid,free_balance:w.free,paid_balance:w.paid});
 const session=()=>({data:{session:{access_token:'fixture-only',user:{id:qa.owner}}}});
 const receipt=(row,w,replayed=false)=>({data:{ok:true,replayed,...row,...amounts(w)}});
 qa.setup=()=>{
  window.user={id:qa.owner};
  for(const [owner,value] of [['gacha-role-a',1500],['gacha-role-b',19]])
   localStorage.setItem('mushiverse-v77-game:user:'+owner,JSON.stringify({coins:value,cards:[],marker:owner}));
  window.db={auth:{getSession:async()=>session()},functions:{async invoke(service,{body}){
   if(service!=='paid-gacha-wallet')return {error:'fixture offline'};
   const owner=qa.owner,w=wallet();qa.actions.push({owner,action:body.action,count:body.count,draw_id:body.draw_id});
   if(body.action==='legendary_status')return {data:{ok:true,legendary:{cap:3,issued:qa.nextEdition-1,remaining:4-qa.nextEdition,enabled:true}}};
   if(body.action==='unified_status'){
    if(qa.blockStatus)return {error:'fixture response intentionally lost'};
    return {data:{ok:true,...amounts(w),paid_draws_enabled:true,draws:w.history.slice(),draws_enabled:qa.summaryMode!=='unverified',has_more:false,...(qa.summaryMode==='absent'?{}:{account_summary:qa.summaryMode==='unverified'?{status:'unverified'}:qa.summaries[owner]})}};
   }
   if(body.action==='unified_receipt'){
    const row=w.history.find(r=>r.draw_id===body.draw_id);qa.blockStatus=false;
    return row?receipt(row,w,true):{data:{ok:false,error:'draw_receipt_not_found'}};
   }
   if(body.action!=='unified_draw')throw Error('Unexpected fixture wallet action');
   const count=body.count,cost=count===10?450:50;
   const previous=w.history.find(r=>r.draw_id===body.draw_id);
   if(previous)return receipt(previous,w,true);
   const source=w.free>=cost?'free':'paid';if(w[source]<cost)return{data:{ok:false,error:'insufficient_balance'}};
   const idFor=tier=>window.mushiverseClassicCards.findIndex(c=>c.rarity===tier)+1;
   const results=Array.from({length:count},(_,i)=>{
    const tier=i===0?qa.rarity:'N';
    return tier==='LR'?{card_id:101,rarity:'LR',edition:qa.nextEdition++}:{card_id:idFor(tier),rarity:tier};
   });
   if(results.some(r=>!r.card_id))throw Error('Fixture requires actual catalogue rarity');
   w[source]-=cost;w.spent+=cost;
   const row={draw_id:body.draw_id,draw_count:count,coins_spent:cost,results,created_at:'2026-12-25T09:00:00Z'};
   w.history.unshift(row);
   if(qa.loseNext){qa.loseNext=false;qa.blockStatus=true;return {error:'fixture response lost after settlement'};}
   const replayed=qa.replayNext;qa.replayNext=false;
   if(qa.delayNext){qa.delayNext=false;await new Promise(resolve=>{qa.release=resolve;});qa.release=null;}
   return receipt(row,w,replayed);
  }}};
  document.dispatchEvent(new Event('mushiverse:profile-account'));window.dispatchEvent(new Event('pageshow'));
 };
 qa.setFunds=(free,paid)=>{const w=wallet();w.free=free;w.paid=paid;document.dispatchEvent(new Event('mushiverse:shop-closed'));};
 qa.switchOwner=owner=>{qa.owner=owner;window.user={id:owner};document.dispatchEvent(new Event('mushiverse:profile-account'));window.dispatchEvent(new Event('pageshow'));};
})();
