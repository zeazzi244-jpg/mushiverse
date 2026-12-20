import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const window = {};
vm.runInNewContext(fs.readFileSync(new URL('../js/hp-battle-engine.js',import.meta.url),'utf8'),{window});
const {createBattle,act}=window.MUSHIVERSEHPBattle;
const cards=()=>[1,2,3].map(i=>({name:'insect'+i,stats:[8,5,6]}));
test('3 vs 3 only and input validation',()=>{
  assert.throws(()=>createBattle(cards().slice(1),cards()));
  assert.throws(()=>createBattle(cards(),[{name:'bad',stats:[-1,2,3]},...cards().slice(1)]));
});
test('turns alternate and guard reduces damage',()=>{
  const b=createBattle(cards(),cards());
  assert.equal(act(b,'enemy','attack'),false);
  assert.equal(act(b,'ally','guard'),true);
  assert.equal(act(b,'enemy','attack'),true);
  assert.equal(b.ally[0].hp,75-Math.round((8*3-5)*.5));
  assert.equal(b.turn,2);
});
test('special needs energy and cannot be spammed',()=>{
  const b=createBattle(cards(),cards());
  assert.equal(act(b,'ally','special'),false);
  for(let i=0;i<2;i++){assert.equal(act(b,'ally','attack'),true);assert.equal(act(b,'enemy','guard'),true);}
  assert.equal(b.ally[0].energy,2);
  assert.equal(act(b,'ally','special'),true);
  assert.equal(b.ally[0].energy,0);
});
test('knockouts rotate active insects and end on third defeat',()=>{
  const a=cards().map(c=>({...c,stats:[100,5,6]}));
  const b=createBattle(a,cards());
  for(let i=0;i<3;i++){
    assert.equal(act(b,'ally','attack'),true);
    if(i<2)assert.equal(act(b,'enemy','guard'),true);
  }
  assert.equal(b.winner,'ally');
  assert.equal(b.active[1],3);
  assert.equal(act(b,'enemy','attack'),false);
});
test('a successful guard banks a 25% counter once',()=>{
  const b=createBattle(cards(),cards());
  assert.equal(act(b,'ally','guard'),true);
  assert.equal(act(b,'enemy','attack'),true);
  assert.equal(act(b,'ally','attack'),true);
  assert.equal(b.log.at(-1).counter,true);
  assert.equal(b.log.at(-1).damage,24);
  assert.equal(act(b,'enemy','attack'),true);
  assert.equal(act(b,'ally','attack'),true);
  assert.equal(b.log.at(-1).counter,false);
});
test('a knockout logs exactly the HP lost and does not damage the entering reserve',()=>{
  for(const [side,target,turn] of [['ally','enemy',0],['enemy','ally',1]]){
    const b=createBattle(cards(),cards());
    b.turn=turn;b[target][0].hp=2;
    assert.ok(act(b,side,'attack'));
    assert.equal(b.log.at(-1).damage,2);
    assert.equal(b[target][1].hp,b[target][1].maxHp);
  }
});
test('CPU guards charged threats, spends energy against exposed fighters, and stays active otherwise',()=>{
  const {cpuMove}=window.MUSHIVERSEHPBattle;
  const b=createBattle(cards(),cards());
  act(b,'ally','attack');act(b,'enemy','attack');
  act(b,'ally','attack');
  assert.equal(cpuMove(b,1),'guard');
  assert.equal(cpuMove(b,0),'attack');
  b.enemy[0].energy=2;
  assert.equal(cpuMove(b,1),'special');
});
