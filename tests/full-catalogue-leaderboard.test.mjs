import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync('www/index.html','utf8');
const ranking=html.match(/<script id="mv104-ranking">([\s\S]+?)<\/script>/u)[1];
const expose='Object.assign(window,{collection,publish,refresh,syncOptedInRanking});';
const ownership=html.slice(html.indexOf('function readCollectionOwnership(){'),html.indexOf('let previousCollector;'));

function harness({stored=true,member=true,current=null,shared=false}={}){
  const names=Array.from({length:400},(_,i)=>'species-'+i);
  const cards=[{id:'classic',name:names[0]},{id:'original',name:names[104]},{id:'original',name:names[104]},
    {id:'not-in-catalogue',name:'unknown'}];
  const mock={
    present:member, kids:false, events:[], entries:[], error:null, methods:[], get latest(){return this.methods.at(-1);},
  };
  const nodes=new Map([
    ['mv104Name',{value:'森の旅人'}],['mv104Status',{textContent:''}],
    ['mv104MyRate',{textContent:''}],['mv104Bar',{style:{}}],
    ['mv104List',{children:[],replaceChildren(){this.children=[];},append(...x){this.children.push(...x);}}]
  ]);
  const query=entries=>{
    const chain={
      select(c){mock.methods.push(['select',c]);return this;},
      eq(c,v){mock.methods.push(['eq',c,v]);return this;},
      order(c,v){mock.methods.push(['order',c,v.ascending]);return this;},
      limit(n){mock.methods.push(['limit',n]);return Promise.resolve({data:entries,error:mock.error});},
      maybeSingle(){return Promise.resolve({data:mock.present?{user_id:'owner',catalogue_total_species:current?.total??null,catalogue_unique_species:current?.count??null}:null});},
      upsert(data){mock.methods.push(['upsert',data]);return Promise.resolve({});},
      update(data){mock.methods.push(['update',data]);return this;},
      then(resolve){resolve({});},
    };
    return chain;
  };
  const window={
    user:{id:'owner'},mushiverseGachaCatalogue:names.map(name=>[name,'N']),mushiverseLegacyGachaNames:names.slice(0,100),
    mushiverseDisplayGachaCards(wallet){return [...wallet,{id:'archive',name:names[350]},{id:'archive',name:names[350]}];},
    db:{from(table){assert.equal(table,'gacha_collection_leaderboard');return query(mock.entries);}},
  };
  const document={
    readyState:'loading',body:{classList:{contains(){return mock.kids;}}},
    getElementById(id){return nodes.get(id);},
    createElement(){return {children:[],setAttribute(){},addEventListener(){},append(...c){this.children.push(...c);}};},
    addEventListener(event,fn){mock.events.push([event,fn]);},
  };
  const localStorage={getItem(k){assert.equal(k,'mushiverse-v77-game:user:owner');return stored?JSON.stringify({cards}):'{';}};
  const species=window.mushiverseGachaCatalogue;
  const speciesNumbers=new Map(species.map(([name],index)=>[name,index+1]));
  if(shared){
    window.mushiverseWithFirstPartner=local=>[...local,{name:names[99]}];
    window.mushiverseDuelCardCounts=()=>new Map([[names[0],3],[names[2],2],[names[99],1],['unknown-server',10]]);
  }
  const context={window,document,localStorage,console,Date,species,speciesNumbers,queueMicrotask};
  runInNewContext(ownership,context);
  runInNewContext(ranking.replace(/\}\)\(\);\s*$/u,expose+'})();'),context);
  return {...window,mock,nodes};
}

test('registration writes the full 400-card count but preserves the legacy score format',async()=>{
  const r=harness();
  assert.equal(r.collection().count,3);
  assert.equal(r.collection().legacy,1);
  await r.publish();
  const row=r.mock.methods.find(([name])=>name==='upsert')[1];
  assert.equal(row.user_id,'owner');
  assert.equal(row.display_name,'森の旅人');
  assert.equal(row.unique_species,1);
  assert.equal(row.total_species,100);
  assert.equal(row.catalogue_unique_species,3);
  assert.equal(row.catalogue_total_species,400);
  assert.match(html,/<label for="mv104Name">ランキングに公開する名前<\/label>/u);
});

test('ranking selects only equal full-catalogue totals and renders the shared ratio',async()=>{
  const r=harness();
  r.mock.entries=[{user_id:'published',display_name:'テスト表示名',catalogue_unique_species:205,catalogue_total_species:400}];
  await r.refresh();
  assert.match(r.nodes.get('mv104MyRate').textContent,/3 \/ 400種類/u);
  assert.deepEqual(r.mock.methods.find(([m])=>m==='eq'),['eq','catalogue_total_species',400]);
  assert.equal(r.mock.methods.find(([m])=>m==='order')[1],'catalogue_unique_species');
  assert.equal(r.nodes.get('mv104List').children[0].children[1].textContent,'205 / 400種類（51%）');
  assert.equal(r.mushiverseCatalogueRankingScore({catalogue_unique_species:null,catalogue_total_species:null}),'集計待ち');
  assert.equal(r.mushiverseCatalogueRankingScore({catalogue_unique_species:401,catalogue_total_species:400}),'集計待ち');
});

test('old opted-in rows can be refreshed but there is no enrollment or data-erasing fallback',async()=>{
  const member=harness();
  await member.syncOptedInRanking();
  const row=member.mock.methods.find(([method])=>method==='update')[1];
  assert.equal(row.catalogue_unique_species,3);
  assert.equal(row.catalogue_total_species,400);
  assert.ok(!('unique_species' in row));
  for(const opts of [{member:false},{stored:false},{current:{count:3,total:400}},{current:{count:5,total:400}}]){
    const r=harness(opts);
    await r.syncOptedInRanking();
    assert.equal(r.mock.methods.some(([method])=>method==='upsert'||method==='update'),false);
  }
});

test('gacha owns one ranking, ties share rank and failed or kid-mode reads never show stale rows',async()=>{
 const r=harness();
 assert.match(ranking,/const mount=byId\('gacha'\);/u);
 assert.match(ranking,/同じ収集数は同順位/u);
 r.mock.entries=[{display_name:'A',catalogue_unique_species:300,catalogue_total_species:400},{display_name:'B',catalogue_unique_species:300,catalogue_total_species:400},{display_name:'C',catalogue_unique_species:201,catalogue_total_species:400},{display_name:'invalid',catalogue_unique_species:401,catalogue_total_species:400}];
 await r.refresh();
 const list=r.nodes.get('mv104List');
 assert.deepEqual(list.children.map(v=>v.value),[1,1,3]);
 assert.match(r.nodes.get('mv104Status').textContent,/上位3人/u);
 r.mock.error={message:'offline'};await r.refresh();
 assert.equal(list.children.length,0);
 assert.match(r.nodes.get('mv104Status').textContent,/読み込めません/u);
 r.mock.kids=true;const reads=r.mock.methods.length;await r.refresh();
 assert.equal(r.mock.methods.length,reads);
 const absent=harness({stored:false});
 await absent.publish();
 assert.equal(absent.mock.methods.some(([m])=>m==='upsert'),false);
});

test('real shared ownership helper unions local, first partner and verified receipt counts only once',async()=>{
 const r=harness({shared:true});assert.equal(r.collection().count,5);assert.equal(r.collection().legacy,3);
 await r.publish();const row=r.mock.methods.find(([m])=>m==='upsert')[1];assert.equal(row.catalogue_unique_species,5);assert.equal(row.unique_species,3);
 const prior=harness({shared:true,current:{count:6,total:400}});await prior.syncOptedInRanking();assert.equal(prior.mock.methods.some(([m])=>m==='update'),false);
});
