import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(readFileSync('js/card-battle.js','utf8'),{window});
const {pool,match,play,ratings,restoreDeck}=window.mushiverseBattle;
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
    const best = g.cpu[g.cpuBoost].stats;
    const skill = Math.max(...best)-best[g.terrain[g.cpuBoost]]>3 ? 'awaken' : true;
    g.cpu.forEach((card,i)=>play(g,card,i===(g.cpuBoost+shift)%3 ? (shift ? true : skill) : false));
    assert.deepEqual([...g.score],[shift,shift]);
  }
});
const {power,bests,pointsFor}=window.mushiverseBattle;
const trio=[[10,6,2],[2,10,6],[6,2,10]].map((stats,i)=>({stats,name:String(i)}));
test('Habitat types form a cycle, ties are neutral, skill uses the peak stat',()=>{
  trio.forEach((card,i)=>{
    const rival=trio[(i+1)%3];
    assert.equal(power(card,rival,i,false).total,12);
    assert.equal(power(card,rival,i,true).total,15);
    assert.equal(power(card,card,i,false).total,10);
    assert.equal(power(rival,card,i,false).total,2);
    assert.equal(power(rival,card,i,'awaken').total,10);
  });
});
test('Awaken and +3 share a single activation, CPU follows the same rule',()=>{
  const g=match(trio);
  g.cpu=trio.slice();g.terrain=[2,0,1];g.cpuBoost=0;
  assert.ok(play(g,trio[0],'awaken'));
  assert.equal(g.rounds[0].a,10);
  assert.equal(g.rounds[0].b,10);
  assert.equal(g.rounds[0].enemyBoost,"awaken");
  assert.equal(play(g,trio[1],true),false);
  assert.equal(g.hand.length,2);
});
test('Score requires a completed victory and local bests keep only five valid results',()=>{
  const g=match(trio);
  assert.equal(pointsFor(g),null);
  g.cpu=[trio[1],trio[2],trio[0]];g.terrain=[0,1,2];g.cpuBoost=0;
  trio.forEach((card,i)=>play(g,card,i===0));
  assert.equal(pointsFor(g),339);
  g.score=[1,1];assert.equal(pointsFor(g),null);
  g.score=[0,2];assert.equal(pointsFor(g),null);
  assert.deepEqual([...bests([120,210,223,305,230],339)],[339,305,230,223,210]);
  assert.deepEqual([...bests([{},-1,999,'300',null],220)],[220]);
  assert.deepEqual([...bests(null)],[]);
});
const {challengeDate,dailyMatch,readDailyBest}=window.mushiverseBattle;
test('Japan midnight starts a new daily puzzle, including New Year',()=>{
  assert.equal(challengeDate(Date.parse('2026-12-31T14:59:59.999Z')),'2026-12-31');
  assert.equal(challengeDate(Date.parse('2026-12-31T15:00:00Z')),'2027-01-01');
});
test('Daily challenges replay identically across catalogue order and use unique loan cards',()=>{
  const first=dailyMatch(species,'2026-12-12');
  assert.deepEqual(first,dailyMatch([...species].reverse(),'2026-12-12'));
  assert.notDeepEqual(first,dailyMatch(species,'2026-12-13'));
  assert.equal(new Set(first.hand.map(card=>card.name)).size,3);
  assert.ok(first.hand.every(c=>c.loan && c.rarity==='N'));
});
test('Daily best rejects stale or corrupted records and handles unavailable storage',()=>{
  const day='2026-12-12';
  for(const [raw,expected] of [['?',null],['null',null],[JSON.stringify({date:day,points:0}),0],[JSON.stringify({date:day,points:346}),null],[JSON.stringify({date:'2026-12-11',points:230}),null]]){
    assert.equal(readDailyBest('test',day,{getItem:()=>raw}),expected);
  }
  assert.equal(readDailyBest('test',day,{getItem(){throw Error()}}),null);
});
const {weeklyMatch,weekStart,recordResult,tuneCPU,attributes,ability}=window.mushiverseBattle;
test('Weekly boss keeps the same identity through Sunday and changes on Monday',()=>{
 const week=weeklyMatch(species,'2026-12-12');
 assert.deepEqual(week,weeklyMatch(species,'2026-12-13'));
 assert.equal(weekStart('2027-01-01'),'2026-12-28');
 assert.notEqual(week.boss,weeklyMatch(species,'2026-12-14').boss);
 assert.ok(week.cpu.every(c=>c.name===week.boss && c.rarity==='SSR'));
});
test('CPU difficulty commits to ordered strength without changing cards',()=>{
 const game=match(trio);
 const fitness=level=>tuneCPU({...game},level).cpu.reduce((sum,c,i)=>sum+c.stats[game.terrain[i]],0);
 assert.ok(fitness(0)<=fitness(1) && fitness(1)<=fitness(2));
});
test('All cards share the power cap. Legendary ability only appears on the owned named LR.',()=>{
 const name='創世の白蝶・アルバセラフ';
 assert.equal(pool(species,[{name,rarity:'LR'}]).some(c=>c.name===name),false);
 const lr=pool(species,[],true)[0];
 assert.equal(attributes(lr).trait,3);
 assert.equal(pool(species,[]).some(c=>c.name===name),false);
 assert.equal(ability(lr,trio[0],lr.stats.indexOf(Math.max(...lr.stats))),2);
 for(const c of [...pool(species,species.map(([name])=>({name}))),lr]){
   assert.equal(c.stats.reduce((a,b)=>a+b),18);
   for(const foe of trio)for(const area of [0,1,2])assert.ok(power(c,foe,area,'ability').total<=15);
 }
});
test('Finished games track the streak and personal record across draws and losses',()=>{
 let record;
 for(const score of [[2,0],[2,1],[1,1],[0,1],[2,0]]) record=recordResult(record,score);
 assert.deepEqual({...record},{wins:3,losses:1,draws:1,streak:1,best:2});
});
test('Expert commits its special to the largest available matchup swing',()=>{
 const game=tuneCPU(match(pool(species,[],false,5),()=>0.26),2);
 function gain(i,skill){
  const card=game.cpu[i], area=game.terrain[i];
  return game.hand.reduce((sum,foe)=>{
   const opposing=power(foe,card,area,false).total;
   const before=power(card,foe,area,false).total-opposing, after=power(card,foe,area,skill).total-opposing;
   return sum+20*(Math.sign(after)-Math.sign(before))+after-before;
  },0);
 }
 assert.equal(gain(game.cpuBoost,game.cpuSkill),Math.max(...game.terrain.flatMap((_,i)=>
  [true,'awaken','ability'].map(skill=>gain(i,skill)))));
});
test('Saved decks restore in order using only the current pool and fail atomically',()=>{
 const {restoreDeck}=window.mushiverseBattle;
 const hand=pool(species,[]);
 const names=hand.map(c=>c.name).reverse();
 assert.deepEqual([...restoreDeck(names,hand)].map(c=>c.name),[...names]);
 for(const invalid of [null,{},[names[0],names[0],names[2]],['absent',...names.slice(1)]]){
  assert.equal(restoreDeck(invalid,hand).length,0);
 }
});
test('Monthly champions are stable through the month and rotate at Japan midnight',()=>{
 const {monthlyMatch,monthStart}=window.mushiverseBattle;
 const before=monthlyMatch(species,'2026-12-01');
 assert.deepEqual(before,monthlyMatch(species,'2026-12-31'));
 assert.equal(monthStart(challengeDate(Date.parse('2026-12-31T15:00:00Z'))),'2027-01-01');
 const after=monthlyMatch(species,'2027-01-01');
 assert.notEqual(before.cpu[0].name,after.cpu[0].name);
 assert.equal(new Set(after.cpu.map(c=>c.name)).size,3);
 assert.ok(after.cpu.every(c=>c.rarity==='SSR'));
});
test('Master commits to a deck order, one special and a turn before player input',()=>{
 const {tuneCPU}=window.mushiverseBattle;
 const g=tuneCPU(match(trio),3), order=g.cpu.slice(),skill=g.cpuSkill,turn=g.cpuBoost;
 assert.equal(new Set(order).size,3);
 assert.ok([true,'ability','awaken'].includes(skill));
 for(const card of trio) assert.equal(play(g,card,false),true);
 assert.deepEqual([...g.cpu],[...order]);
 assert.equal(g.rounds.filter(r=>r.enemyBoost).length,1);
 assert.equal(g.rounds[turn].enemyBoost,skill);
});


test('Five-card mirror match consumes five distinct cards and one special',()=>{
 const team=pool(species,species.slice(0,5).map(([name])=>({name})));
 const g=match(team,()=>0.4);
 assert.equal(g.terrain.length,5);
 assert.equal(new Set(g.terrain).size,3);
 for(const card of team) assert.equal(play(g,card,false),true);
 assert.equal(g.rounds.length,5);
 assert.equal(play(g,team[0],false),false);
 assert.equal(g.rounds.filter(r=>r.enemyBoost).length,1);
});
test('Five-card CPU difficulty preserves every card and commits before play',()=>{
 const team=pool(species,species.slice(0,5).map(([name])=>({name})));
 for(const level of [0,1,2,3]){
  const g=tuneCPU(match(team,()=>0.4),level);
  assert.equal(g.cpu.length,5);
  assert.equal(new Set(g.cpu).size,5);
  assert.ok(g.cpuBoost>=0 && g.cpuBoost<5);
  const order=g.cpu.slice();
  for(const card of team) assert.ok(play(g,card,false));
  assert.deepEqual(g.cpu,order);
 }
});


test('Five-card loan decks remain free, distinct and independently restorable',()=>{
 const hand=pool(species,[],false,5);
 assert.equal(hand.length,5);
 assert.equal(new Set(hand.map(c=>c.name)).size,5);
 assert.ok(hand.every(c=>c.loan && c.rarity==='N'));
 const names=hand.map(c=>c.name);
 assert.equal(restoreDeck(names,hand,5).length,5);
 assert.equal(restoreDeck(names,hand).length,0);
 assert.equal(restoreDeck([names[0],...names.slice(0,4)],hand,5).length,0);
});

function battleScreen(data=new Map(),allowFive=true,roster=species,now=null){
  class Element {
    constructor(tag){this.tag=tag;this.children=[];this.classList={add(){}};this.isConnected=true;this.dataset={};}
    append(...nodes){this.children.push(...nodes);}
    insertBefore(node,other){const i=this.children.indexOf(other);if(i<0)throw Error("fixture: missing reference");this.children.splice(i,0,node);}
    replaceChildren(...nodes){this.children=nodes;}
    after(node){this.parent.append(node);}
    setAttribute(key,value){this[key]=value;}
    focus(){}
    showModal(){this.open=true;}
    close(){this.open=false;this.onclose?.();}
  }
  function all(root,predicate){
    return [...(predicate(root)?[root]:[]),...root.children.flatMap(c=>all(c,predicate))];
  }
  const body=new Element('body'),anchor=new Element('div');
  anchor.parent=body;body.append(anchor);
  const document={body,createElement:tag=>new Element(tag),createElementNS:(_ns,tag)=>new Element(tag),addEventListener(){},
    getElementById:id=>all(body,node=>node.id===id)[0]};
  const localStorage={getItem:key=>data.get(key)??null,setItem:(key,val)=>data.set(key,val)};
  const events=new Map();
  const appWindow={mushiverseCardArt:()=>new Element('img'),
    addEventListener(name,handler){events.set(name,handler);}};
  runInNewContext(readFileSync('js/card-battle.js','utf8'),{
    window:appWindow, document, localStorage, Option:class extends Element {constructor(){super('option');}},
    ...(now===null?{}:{Date:class extends Date{static now(){return typeof now==='function'?now():now;}}})
  });
  appWindow.mushiverseBattle.mount(anchor,roster,()=>[],()=> 'ja',{allowFive});
  const open=()=>document.getElementById('mvDuelOpen').onclick();
  const dialog=document.getElementById('mvDuel');
  const find=(klass)=>all(dialog,node=>node.className===klass)[0];
  const mode=(text)=>all(dialog,node=>node.tag==='button'&&node.textContent===text)[0];
  return {dialog,find,mode,all,document,open,appWindow,localStorage,
    updateInventory:()=>events.get('mushiverse:duel-inventory')(),
    lineup:()=>all(dialog,n=>n.className==='duelChip').map(n=>n.textContent.replace(/ ×$/,''))};
}

test('The last saved mode and deck order survive a restart without leaking into another profile',()=>{
  const data=new Map(), first=battleScreen(data);
  first.open();
  first.mode('5 vs 5').onclick();
  first.find('duelChip').onclick();
  first.find('duelCard').onclick();
  assert.deepEqual(first.lineup(),['種1','種2','種3','種4','種0']);
  first.find('duelSaveDeck').onclick();
  const next=battleScreen(data);
  next.open();
  assert.deepEqual(next.lineup(),first.lineup());
  assert.equal(next.mode('5 vs 5')['aria-pressed'],'true');
  next.dialog.close();
  next.appWindow.user={id:'other'};
  next.open();
  assert.equal(next.lineup().length,3);
  next.dialog.close();
  next.appWindow.user=null;
  next.open();
  next.mode('3 vs 3').onclick();
  next.find('duelSaveDeck').onclick();
  next.dialog.close();
  next.open();
  assert.equal(next.lineup().length,3);
  next.mode('5 vs 5').onclick();
  assert.deepEqual(next.lineup(),first.lineup());
});

test('Confirmed wallet cards are playable without minting local cards or granting loans XP',()=>{
  const data=new Map();
  const {appWindow,open,all,dialog,find,lineup}=battleScreen(data);
  appWindow.user={id:'player'};
  appWindow.mushiverseHasDuelSeraph=()=>true;
  appWindow.mushiverseDuelCards=()=>new Map([['種100','SSR'],['unknown','SSR']]);
  open();
  const lr='創世の白蝶・アルバセラフ';
  assert.deepEqual(lineup(),['種100',lr,'種0']);
  assert.equal(all(dialog,node=>node.className==='duelCardProgress').length,2);
  assert.equal(all(dialog,node=>node.tag==='small' && node.textContent==='SSR').length,1);
  find('duelGo').onclick();
  for(let i=0;i<3;i++){
    find('duelCard').onclick();
    if(i<2)find('duelGo').onclick();
  }
  const xp=JSON.parse(data.get('mv-duel-v2:user:player:practice-xp-v1'));
  assert.deepEqual(Object.keys(xp),['種100',lr]);
  assert.ok([10,15,30].includes(xp[lr]));
  assert.equal(data.has('mushiverse-v77-game:user:player'),false);
});

test('Late inventory does not undo manual edits or replace the hand during a match',()=>{
  const screen=battleScreen();
  const {appWindow,open,find,dialog,updateInventory,lineup}=screen;
  appWindow.user={id:'player'};
  open();
  find('duelChip').onclick();
  assert.deepEqual(lineup(),['種1','種2']);
  dialog.scrollTop=125;
  appWindow.mushiverseDuelCards=()=>new Map([['種2','R']]);
  updateInventory();
  assert.deepEqual(lineup(),['種1','種2']);
  assert.equal(dialog.scrollTop,125);
  assert.equal(find('duelGo').disabled,true);
  screen.mode('おまかせ').onclick();
  find('duelGo').onclick();
  const first=find('duelCard');
  appWindow.mushiverseDuelCards=()=>new Map([['種100','SSR']]);
  updateInventory();
  assert.equal(find('duelCard'),first);
  first.onclick();
  assert.match(find('duelResult').textContent,/^ラウンド 1\/3/);
});

test('Returning five-card users start with three eligible cards and can still load the intact five-card deck',()=>{
  const key='mv-duel-v2:guest:';
  const data=new Map([[key+'deck5',JSON.stringify(['種4','種3','種2','種1','種0'])]]);
  data.set(key+'deckSize','5');
  const prior=new Map(data),screen=battleScreen(data);
  screen.open();
  assert.equal(screen.mode('3 vs 3')['aria-pressed'],'true');
  assert.deepEqual(screen.lineup(),['種2','種1','種0']);
  assert.deepEqual(data,prior);
  screen.mode('5 vs 5').onclick();
  assert.deepEqual(screen.lineup(),['種4','種3','種2','種1','種0']);
  screen.dialog.close();
  data.set(key+'preferredTeamSize','8');
  data.set(key+'deck5','["bad"]');
  screen.open();
  assert.equal(screen.lineup().length,3);
  assert.equal(screen.find('duelGo').disabled,false);
});

test('Battle entry plays five cards through final result and persists only versioned deck and scores',()=>{
  const previous='mv-duel-v2:guest';
  const oldDeck=['種2','種0','種1'];
  const data=new Map([[previous+':deck',JSON.stringify(oldDeck)],[previous,'[333]']]);
  const {dialog,find,mode,all,document,open}=battleScreen(data);
  open();
  assert.equal(mode('3 vs 3')['aria-pressed'],'true');
  mode('5 vs 5').onclick();
  assert.ok(all(dialog,node=>node.textContent==='5 vs 5 · 5/5').length);
  assert.ok(find('duelDailyStart'));
  assert.equal(all(dialog,node=>node.className==='duelChip').length,5);
  find('duelSaveDeck').onclick();
  assert.deepEqual(JSON.parse(data.get(previous+':deck5')),[...oldDeck,'種3','種4']);
  assert.equal(data.get(previous+':deck'),JSON.stringify(oldDeck));
  find('duelGo').onclick();
  for(let i=1;i<=5;i++){
    assert.match(document.getElementById('mvDuelTitle').textContent,new RegExp('^'+i+'/5'));
    assert.equal(all(dialog,node=>node.tag==='button'&&node.className==='duelCard').length,6-i);
    if(i===1)mode('固有技').onclick();
    assert.equal(mode('固有技').disabled,i>1);
    all(dialog,node=>node.tag==='button'&&node.className==='duelCard')[0].onclick();
    assert.match(find('duelResult').textContent,new RegExp('^ラウンド '+i+'/5'));
    if(i<5) {
      assert.equal(data.has(previous+':results'),false);
      assert.equal(find('duelGo').textContent,'次のラウンドへ');
      find('duelGo').onclick();
    }
  }
  assert.equal(all(dialog,node=>node.role==='status').length,1);
  const result=JSON.parse(data.get(previous+':results'));
  const final=all(dialog,node=>node.role==='status')[0];
  const [,a,b]=result.recent[0];
  assert.equal(final.textContent,'最終結果 · '+(a>b?'勝利':a<b?'敗北':'引き分け')+' · '+a+' : '+b);
  assert.ok(dialog.children.indexOf(final)<dialog.children.indexOf(find('duelResult')));
  assert.equal(result.wins+result.losses+result.draws,1);
  assert.equal(data.get(previous),'[333]');
});

test('Five-card story boss lasts all five rounds; rotating challenges keep their shared three-card rules',()=>{
 const key='mv-duel-v2:guest';
 const screen=battleScreen(new Map([[key+':chapters','2']]));
 screen.open();
 screen.mode('5 vs 5').onclick();
 screen.mode('森の遠征 3').onclick();
 for(let i=1;i<=5;i++){
   screen.find('duelCard').onclick();
   assert.match(screen.find('duelResult').textContent,new RegExp('^ラウンド '+i+'/5'));
   if(i<5)screen.find('duelGo').onclick();
 }
 screen.mode('編成に戻る').onclick();
 screen.find('duelDailyStart').onclick();
 assert.match(screen.document.getElementById('mvDuelTitle').textContent,/^1\/3/);
});

test('Three- and five-card personal bests use separate limits and preserve existing scores',()=>{
 const {bests}=window.mushiverseBattle;
 assert.deepEqual([...bests([340],535,5)],[535,340]);
 assert.deepEqual([...bests([340],535)],[340]);
 const key='mv-duel-v2:guest';
 const screen=battleScreen(new Map([[key,'[300]'],[key+':best5','[510]']]));
 screen.open();
 assert.match(screen.find('duelBoard').children[0].textContent,/300$/);
 screen.mode('5 vs 5').onclick();
 assert.match(screen.find('duelBoard').children[0].textContent,/510$/);
 screen.mode('3 vs 3').onclick();
 assert.match(screen.find('duelBoard').children[0].textContent,/300$/);
});

test('Optimized master picks the same best 5-card strategy as exhaustive power scoring',()=>{
 const g=match(pool(species,[],false,5),()=>0.42);
 const originals=g.cpu.slice();
 const permutations=cards=>cards.length===0?[[]]:cards.flatMap((card,i)=>permutations(cards.filter((_,j)=>j!==i)).map(rest=>[card,...rest]));
 let best;
 for(const order of permutations(originals)) for(let turn=0;turn<5;turn++) for(const skill of [true,'awaken','ability']){
   let value=0;
   order.forEach((card,i)=>{
     const area=g.terrain[i];
     for(const foe of g.hand){
       const d=power(card,foe,area,i===turn&&skill).total-power(foe,card,area,false).total;
       value+=20*Math.sign(d)+d;
     }
   });
   if(!best||value>best.value) best={order,turn,skill,value};
 }
 tuneCPU(g,3);
 assert.deepEqual([...g.cpu],best.order);
 assert.equal(g.cpuBoost,best.turn);
 assert.equal(g.cpuSkill,best.skill);
});

test('practice XP is earned only by owned non-loan cards in completed matches', () => {
  const {addPracticeXp,cardProgress}=window.mushiverseBattle;
  const owned=new Set(['a','loan','__proto__']);
  const g={terrain:[0,1,2,0,1],score:[3,2],rounds:[
    {card:{name:'a'}},{card:{name:'a'}},{card:{name:'loan',loan:true}},
    {card:{name:'__proto__'}},{card:{name:'unowned'}}
  ]};
  const previous={a:90,unowned:99};
  assert.equal(JSON.stringify(addPracticeXp(previous,g,owned)),'{"a":120,"__proto__":30}');
  assert.equal(JSON.stringify(addPracticeXp(previous,{...g,rounds:[]},owned)),'{"a":90}');
  assert.equal(addPracticeXp({former:85},g,owned,new Set([...owned,'former'])).former,85);
  assert.equal(cardProgress(120).level,2);
  assert.equal(cardProgress(120).step,20);
  assert.equal(cardProgress(999999).level,20);
  assert.equal(cardProgress('100').xp,0);
  assert.equal(addPracticeXp({a:1890},g,owned).a,1900);
});

test('Recent results accept classic and extended scores and bound device history',()=>{
 const {recentMatches}=window.mushiverseBattle;
 assert.equal(recentMatches({wins:3}).length,0);
 const rows=[[3,2,1],[5,3,0],[5,0,0],[3,3,1],[5,-1,1],[5,'1',2],[4,2,1],null];
 assert.deepEqual(JSON.parse(JSON.stringify(recentMatches({recent:rows}))),rows.slice(0,3));
 assert.equal(recentMatches({recent:Array(20).fill([5,5,0])}).length,10);
});

test('training form thresholds depend only on local progress, including capped XP',()=>{
 const {cardProgress}=window.mushiverseBattle;
 for(const [xp,form] of [[0,0],[899,0],[900,1],[1899,1],[1900,2],[2000,2]]){
  assert.equal(cardProgress(xp).form,form);
 }
});

test('practice offers exactly one of three supports on one quarter of roll space',()=>{
  const {offerPracticeSupport}=window.mushiverseBattle;
  const team=pool(species,owned);
  const counts={tarantula:0,riock:0,centipede:0,none:0};
  for(let i=0;i<120;i++){
    const g=offerPracticeSupport(match(team,()=>.4),()=>i/120);
    counts[g.support?.id??'none']++;
  }
  assert.deepEqual(counts,{tarantula:10,riock:10,centipede:10,none:90});
  assert.equal(match(team).support,undefined);
  assert.equal(window.mushiverseBattle.dailyMatch(species,'2026-12-19').support,undefined);
  assert.equal(window.mushiverseBattle.weeklyMatch(species,'2026-12-19').support,undefined);
  assert.equal(window.mushiverseBattle.monthlyMatch(species,'2026-12-19').support,undefined);
});

test('all support effects are bounded and consume no extra card or special',()=>{
  const {offerPracticeSupport,power,pointsFor}=window.mushiverseBattle;
  const team=pool(species,owned);
  for(const [roll,id] of [[.02,'tarantula'],[.11,'riock'],[.2,'centipede']]){
    const g=offerPracticeSupport(match(team,()=>.4),()=>roll);
    g.cpuBoost=0;
    assert.equal(play(g,team[0],false,'not-offered'),false);
    assert.equal(g.rounds.length,0);
    assert.equal(g.support.used,false);
    assert.equal(play(g,team[0],false,id),true);
    const r=g.rounds[0],op=power(r.foe,r.card,r.area,r.enemyBoost);
    const delta=id==='tarantula'?2:id==='riock'?Math.min(3,Math.max(1,op.extra)):1;
    assert.equal(r.b,Math.max(0,op.total-delta));
    assert.equal(r.support.id,id);
    assert.equal(g.boost,true);
    assert.equal(g.hand.length,2);
    assert.equal(play(g,team[1],false,id),false);
    assert.equal(play(g,team[1],false),true);
    assert.equal(g.rounds[1].support?.reduction,id==='centipede'?1:undefined);
    assert.equal(play(g,team[2],false),true);
    assert.equal(g.rounds[2].support,undefined);
    g.score=[3,0];
    assert.equal(pointsFor(g),null);
  }
});

test('passing on support leaves ordinary scoring and an unused effect intact',()=>{
  const {offerPracticeSupport,pointsFor}=window.mushiverseBattle;
  const team=pool(species,owned);
  const original=match(team,()=>.4);
  const offered=offerPracticeSupport(match(team,()=>.4),()=>.2);
  for(const card of team){play(original,card,false);play(offered,card,false);}
  assert.deepEqual(offered.rounds,original.rounds);
  assert.deepEqual(offered.score,original.score);
  assert.equal(pointsFor(offered),pointsFor(original));
  assert.equal(offered.support.used,false);
});

test('powered form visuals only follow activations, not carried poison or ordinary turns',()=>{
  const {roundForms,offerPracticeSupport,power}=window.mushiverseBattle;
  const forms=r=>Object.values(roundForms(r));
  assert.deepEqual(forms({}),[null,null]);
  assert.deepEqual(forms({boost:'awaken',enemyBoost:'ability'}),['skill','skill']);
  assert.deepEqual(forms({support:{activated:true}}),['assist',null]);
  assert.deepEqual(forms({boost:true,support:{activated:true}}),['fusion',null]);
  assert.deepEqual(forms({support:{id:'centipede',activated:false},enemyBoost:true}),[null,'skill']);
  const team=pool(species,owned);
  const g=offerPracticeSupport(match(team,()=>.2),()=>.2);
  const first=g.hand[0];
  assert.equal(play(g,first,true,'centipede'),true);
  assert.equal(g.rounds[0].a,power(first,g.rounds[0].foe,g.rounds[0].area,true).total);
  assert.deepEqual(forms(g.rounds[0]),['fusion','skill']);
  assert.equal(play(g,g.hand[0],false),true);
  assert.equal(g.rounds[1].support.reduction,1);
  assert.deepEqual(forms(g.rounds[1]),[null,null]);
});

test('three-only production mode preserves previously saved five-card deck and score',()=>{
  const data=new Map([['mv-duel-v2:guest:deckSize','5'],['mv-duel-v2:guest:deck5','["種0","種1","種2","種3","種4"]'],['mv-duel-v2:guest:best5','[15]']]);
  const prior=new Map(data);
  const screen=battleScreen(data,false);
  screen.open();
  assert.equal(screen.mode('5 vs 5'),undefined);
  assert.equal(screen.lineup().length,3);
  assert.deepEqual(data,prior);
});
test('duplicate boosts count same canonical name only, cap at +4 and ignore the limited LR',()=>{
  const {duplicateLevels}=window.mushiverseBattle;
  const names=['甲','乙','創世の白蝶・アルバセラフ'];
  const entries=[{name:'甲',rarity:'N'},{name:'ア',rarity:'N'},{name:names[2],rarity:'LR'}];
  const boosts=duplicateLevels(names,entries,new Map([['甲',1],['乙',30],[names[2],2]]));
  assert.equal(boosts.get('甲'),1);
  assert.equal(boosts.get('乙'),4);
  assert.equal(boosts.has(names[2]),false);
  assert.equal(boosts.has('ア'),false);
});
test('HP XP rewards only participating owned cards once and caps at Lv20',()=>{
  const xp=window.mushiverseBattle.hpExperience({甲:90,乙:1895},['甲','甲','乙','貸出'],'ally',new Set(['甲','乙']));
  assert.equal(xp.awards.length,2);
  assert.equal(xp.next.甲,120);
  assert.equal(xp.awards[0].level,2);
  assert.equal(xp.awards[1].earned,5);
  assert.equal(xp.next.貸出,undefined);
  assert.equal(window.mushiverseBattle.hpExperience({},['甲'],'enemy',new Set(['甲'])).next.甲,10);
  assert.equal(window.mushiverseBattle.hpExperience({},['甲'],null,new Set(['甲'])).awards.length,0);
});

const frostRoster=[...species,['霜玻璃グラディス','N'],['霜玻璃アルケロン','N'],['霜玻璃セクティラ','N']];
test('Winter festival has a recurring JST season with unique original enemies and no LR',()=>{
  const {winterChallenge,winterMatch}=window.mushiverseBattle;
  for(const date of ['2026-12-20','2027-01-11','2027-06-01','2027-02-30','bad']){
    assert.equal(winterChallenge(frostRoster,date),null);
    assert.equal(winterMatch(frostRoster,date),null);
  }
  const event=winterChallenge(frostRoster,'2027-01-01');
  assert.equal(event.start,'2026-12-21');
  assert.equal(event.end,'2027-01-10');
  assert.equal(winterChallenge(frostRoster,'2027-01-10').start,event.start);
  assert.equal(winterChallenge(frostRoster,'2027-12-21').start,'2027-12-21');
  assert.equal(winterChallenge(species,'2026-12-21'),null);
  const game=winterMatch(frostRoster,'2026-12-21');
  assert.equal(game.hand.length,3);
  assert.equal(new Set(game.cpu.map(x=>x.name)).size,3);
  assert.ok(game.cpu.every(x=>x.name.startsWith('霜玻璃')&&x.rarity!=='LR'));
  assert.deepEqual(game,winterMatch(frostRoster.slice().reverse(),'2027-01-10'));
});
test('Winter play is free and persists only an account-local seasonal score; no cards, coins or XP',()=>{
  const data=new Map();
  const screen=battleScreen(data,false,frostRoster,Date.parse('2026-12-20T15:00:00Z'));
  screen.appWindow.user={id:'winter-player'};
  screen.open();
  const button=screen.find('duelWinterStart');
  assert.ok(button);
  assert.ok(screen.all(screen.dialog,n=>n.textContent?.includes('カード・コイン報酬はありません。')).length);
  button.onclick();
  for(let i=0;i<3;i++){
    screen.find('duelCard').onclick();
    if(i<2)screen.find('duelGo').onclick();
  }
  const key='mv-duel-v2:user:winter-player:winter';
  assert.equal(JSON.parse(data.get(key)).date,'2026-12-21');
  assert.deepEqual([...data.keys()],[key]);
  screen.dialog.close();
  screen.appWindow.user={id:'new-player'};
  screen.open();
  assert.ok(screen.find('duelWinterStart'));
  assert.equal([...data.keys()].length,1);
});
test('Expired winter season cannot start a new match or save a late score',()=>{
  let now=Date.parse('2027-01-10T14:59:50Z');
  const data=new Map(),screen=battleScreen(data,false,frostRoster,()=>now);
  screen.open();
  screen.find('duelWinterStart').onclick();
  now=Date.parse('2027-01-10T15:00:01Z');
  for(let i=0;i<3;i++){
    screen.find('duelCard').onclick();
    if(i<2)screen.find('duelGo').onclick();
  }
  assert.equal(data.size,0);
  screen.find('duelGo').onclick();
  assert.equal(screen.find('duelWinterStart'),undefined);
  assert.ok(screen.find('duelDailyStart'));
});
