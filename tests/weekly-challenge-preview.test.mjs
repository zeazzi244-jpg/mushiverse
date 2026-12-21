import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
const window={};
runInNewContext(readFileSync('www/js/card-battle.js','utf8'),{window});
const api=window.mushiverseBattle;
const species=[['A','N'],['B','N'],['C','N'],['Z','SSR'],['D','SSR']];
test('weekly preview and actual rotation share the same boss over a JST calendar week',()=>{
  const dates=['2026-12-21','2026-12-23','2026-12-27'];
  const initial=api.weeklyChallenge(species,dates[0]);
  assert.equal(initial.start,'2026-12-21');
  assert.equal(initial.end,'2026-12-27');
  for(const date of dates){
    assert.equal(api.weeklyChallenge(species,date).boss[0],initial.boss[0]);
    const game=api.weeklyMatch(species,date);
    assert.equal(game.boss,initial.boss[0]);
    assert.equal(game.hand.length,3);
    assert.ok(game.cpu.every(card=>card.name===game.boss));
  }
  assert.notEqual(api.weeklyChallenge(species,'2026-12-28').boss[0],initial.boss[0]);
});
test('weekly preview handles year boundaries, no SSR and catalogue ordering',()=>{
  const week=api.weeklyChallenge(species,'2027-01-01');
  assert.equal(week.start,'2026-12-28');
  assert.equal(week.end,'2027-01-03');
  assert.equal(api.weeklyChallenge(species.slice().reverse(),'2027-01-01').boss[0],week.boss[0]);
  assert.equal(api.weeklyChallenge(species.slice(0,3),'2027-01-01').boss,null);
  assert.equal(api.challengeDate(Date.parse('2026-12-20T15:00:00Z')),'2026-12-21');
});