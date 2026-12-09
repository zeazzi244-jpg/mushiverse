import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const index=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const begin=index.indexOf('function syncStartupBackend(){');
const end=index.indexOf('\nfunction init(){',begin);
assert.ok(begin>=0&&end>begin);
const source=index.slice(begin,end);

test('startup does not make blocking network getUser request before login',()=>{
  assert.doesNotMatch(source,/db\.auth\.getUser\(/);
  assert.match(source,/db\.auth\.getSession\(/);
});
test('startup subscribes to session events before restoring session',()=>{
  assert.ok(source.indexOf('db.auth.onAuthStateChange(')<source.indexOf('db.auth.getSession('));
  assert.match(source,/event==='INITIAL_SESSION'/);
  assert.match(source,/applyStartupUser\(data\?\.session\?\.user\|\|null\)/);
});
test('server data access still goes through authorized Supabase client',()=>{
  assert.match(index,/db\.from\('insect_posts'\)/);
  assert.match(index,/db\.functions\.invoke\('get-premium-status'/);
});

test('initial DOM wiring does not require optional copy in Home or Collection', async () => {
  const {runInNewContext} = await import('node:vm');
  const html = readFileSync(new URL('../www/index.html',import.meta.url),'utf8');
  const start=html.indexOf("$('mvCollectorPanel').innerHTML=");
  const end=html.indexOf('function authUI(){',start);
  assert.ok(start>=0&&end>start);
  const fragment=html.slice(start,end);
  const submit={disabled:false};
  const post={insertAdjacentHTML(where,value){this.notice=[where,value];},querySelector:()=>null};
  const collector={innerHTML:''};
  const photoHelp={textContent:''};
  const dom={mvCollectorPanel:collector,post,recordForm:{querySelector:()=>submit},photo:{nextElementSibling:photoHelp},home:{querySelector:()=>null},collection:{querySelector:()=>null}};
  runInNewContext(fragment,{$:id=>dom[id]});
  assert.match(collector.innerHTML,/id="authArea"/);
  assert.match(post.notice[1],/id="mvPostSignIn"/);
  assert.equal(submit.disabled,true);
  assert.match(photoHelp.textContent,/個人情報/);
});

test('later Collection and version initialization can read boot globals safely', async()=>{
  const {runInNewContext}=await import('node:vm');
  const declared=index.split('\n').filter(x=>x==='window.globalPreferredLanguage=globalPreferredLanguage;');
  assert.equal(declared.length,1);
  const w={};
  runInNewContext(declared[0],{window:w,globalPreferredLanguage:()=> 'en'});
  assert.equal(w.globalPreferredLanguage(),'en');
  const match=index.match(/globalReady=([^;\n]+);/);
  assert.ok(match);
  assert.equal(runInNewContext(match[1],{window:{}}),false);
  assert.equal(runInNewContext(match[1],{window:{globalDbCapabilityV30:{available:true}}}),true);
});
