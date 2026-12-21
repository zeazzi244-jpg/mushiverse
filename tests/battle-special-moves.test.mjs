import test from 'node:test';
import assert from 'node:assert/strict';
import {specialMoveFor} from '../js/battle-special-moves.mjs';

test('every insect gets a stable named special move',()=>{
  const names=new Set();
  for(let i=0;i<400;i++){
    const card={id:'オリジナル昆虫'+i,trait:i%3,rarity:i%10===0?'SSR':'N'};
    const a=specialMoveFor(card),b=specialMoveFor(card);
    assert.ok(a.name&&a.en&&a.description);
    assert.deepEqual(a,b);
    names.add(a.name);
  }
  assert.ok(names.size>=12,'different insects should receive move variants');
});
test('the unique platinum LR gets a dedicated named special',()=>{
  const move=specialMoveFor({id:'創世の白蝶・アルバセラフ',trait:3,rarity:'LR'});
  assert.match(move.name,/白金/);
  assert.equal(move.key,3);
});
test('special move identity does not mutate a card or affect stats',()=>{
  const card=Object.freeze({id:'森のクワガタ',trait:0,attack:20,hp:60,rarity:'SSR'});
  specialMoveFor(card);
  assert.equal(card.attack,20);
  assert.equal(card.hp,60);
});

test('all known insect silhouettes have an animation, including generic insects',()=>{
  const examples=[
    ['オオクワガタ','stag'],['ヘラクレスカブト','rhino'],
    ['白い蝶','wing'],['オニヤンマトンボ','wing'],
    ['ハナカマキリ','mantis'],['オリジナル昆虫X','charge']
  ];
  for(const [id,expected] of examples){
    const move=specialMoveFor({id,trait:0,rarity:'N'});
    assert.equal(move.choreography,expected,id);
  }
});

test('species metadata selects motion even for original fantasy insect names',()=>{
  const examples=[['stag-beetle','stag'],['rhinoceros-beetle','rhino'],
    ['swallowtail-butterfly','wing'],['dragonfly','wing'],['mantis','mantis']];
  for(const [species,expected] of examples){
    const move=specialMoveFor({id:'架空昆虫・ゼロ',species,trait:1,rarity:'SR'});
    assert.equal(move.choreography,expected,species);
  }
});
