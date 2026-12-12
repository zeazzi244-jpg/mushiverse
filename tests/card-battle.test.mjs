import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(readFileSync('js/card-battle.js','utf8'),{window});
const {pool,match,play,ratings}=window.mushiverseBattle;
const species=Array.from({length:400},(_,i)=>['種'+i,i<200?'N':'SSR']);
const owned=Object.freeze([{name:'種380'},{name:'種380'},{name:'unknown'}]);
test('Loans only fill missing slots with commons, without mutation',()=>{
  const team=pool(species,owned);
  assert.equal(team.length,3);
  assert.equal(team[0].name,'種380');
  assert.ok(team.slice(1).every(c=>c.loan && c.rarity==='N'));
  assert.equal(pool(species,[]).length,3);
  assert.equal(pool(species,species.map(([name])=>({name}))).length,400);
  assert.throws(()=>match(team.slice(1)));
  assert.throws(()=>match([team[0],team[0],team[2]]));
});
test('All species get a stable budget and three distinct strengths',()=>{
  for(const [name] of species){
    const stats=ratings(name);
    assert.equal(stats.reduce((a,b)=>a+b),18);
    assert.equal(new Set(stats).size,3);
    assert.deepEqual(stats,ratings(name));
  }
});
test('CPU commits, bonus and cards cannot be replayed, match ends after three rounds',()=>{
  const team=pool(species,owned),g=match(team);
  assert.equal(new Set(g.terrain).size,3);
  const cpu=g.cpu.slice();
  assert.equal(play(g,team[0],true),true);
  assert.equal(play(g,team[0],false),false);
  assert.equal(play(g,team[1],true),false);
  assert.equal(play(g,team[1],false),true);
  assert.equal(play(g,team[2],false),true);
  assert.equal(play(g,team[2],false),false);
  assert.deepEqual(g.cpu,cpu);
  assert.equal(g.rounds.filter(r=>r.enemyBoost).length,1);
  assert.equal(g.rounds.length,3);
  assert.equal(team.length,3);
});
test('Mirror plays tie and a shifted bonus trades one win each',()=>{
  for(const shift of [0,1]){
    const g=match(pool(species,[]));
    g.cpu.forEach((card,i)=>play(g,card,i===(g.cpuBoost+shift)%3));
    assert.deepEqual([...g.score],[shift,shift]);
  }
});
