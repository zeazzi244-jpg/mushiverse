import assert from 'node:assert/strict';
import test from 'node:test';
import {loadPartner} from '../js/first-partner-tutorial.mjs';
import {createSoloBattle, resolveSoloRound, SOLO_TURN_MS} from '../js/solo-battle.mjs';

const card={id:'mv-classic-001',name:'紅玻璃ルーメル',rarity:'N',stats:[42,46,50]};
const catalogue=[card];
function fixture(reply, user='starter'){
 return {
  auth:{getSession:async()=>({data:{session:{user:{id:user}}}})},
  rpc:async(name,args)=>{
   assert.equal(name,'first_partner_v1');
   assert.deepEqual(Object.keys(args),['action']);
   return {data:reply};
  }
 };
}
for(const stage of ['battle','invite','home']){
 test('restores partner at '+stage,async()=>{
  const client=fixture({cardId:card.id,rarity:'N',stage});
  const receipt=await loadPartner(client,'starter','resume',()=>'starter',catalogue);
  assert.equal(receipt.stage,stage);
  assert.equal(receipt.card,card);
  assert.equal(receipt.status,stage==='battle'?'pending':'completed');
 });
}
test('no grant for an excluded account or an unknown card',async()=>{
 for(const reply of [null,{cardId:'unknown',stage:'battle',rarity:'N'}]){
  assert.equal(await loadPartner(fixture(reply),'starter','resume',()=>'starter',catalogue),null);
 }
});
test('rejects a response after account switch',async()=>{
 let owner='starter';
 const client=fixture(null);
 client.rpc=async()=>{owner='another';return {data:{stage:'battle',cardId:card.id,rarity:'N'}}};
 assert.equal(await loadPartner(client,'starter','resume',()=>owner,catalogue),null);
});
test('server error can be retried without a client grant',async()=>{
 const client=fixture(null);
 client.rpc=async()=>({error:{message:'unavailable'}});
 await assert.rejects(loadPartner(client,'starter','resume',()=>'starter',catalogue),/unavailable/);
});
test('guided battle uses a ten-second turn, real special damage and HP-zero KO',()=>{
 assert.equal(SOLO_TURN_MS,10000);
 let game=createSoloBattle(card,{...card,name:'白透紋ヴェーラ'});
 for(let i=0;i<10;i++)game=resolveSoloRound(game,'rock','rock');
 assert.equal(game.history.at(-1).damage,0);
 assert.equal(game.player[0].gauge,100);
 for(let i=0;i<40&&!game.winner;i++){
  const before=game.cpu[0].hp;
  game=resolveSoloRound(game,'rock','scissors',{special:i===0});
  assert.equal(game.history.at(-1).damage,before-game.cpu[0].hp);
  if(i===0)assert.equal(game.history.at(-1).skillUsed,true);
 }
 assert.equal(game.winner,'player');
 assert.equal(game.cpu[0].hp,0);
 assert.equal(game.history.at(-1).knockout,true);
});
