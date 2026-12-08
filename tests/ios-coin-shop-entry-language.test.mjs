import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const html=readFileSync('www/index.html','utf8');
const script=html.match(/<script id="mv134-coin-store">([\s\S]*?)<\/script>/)[1];
function shop({native=true}={}){
  const events=new Map(), nativeCalls=[];
  const node=()=>({children:[],dataset:{},attrs:{},prepend(value){this.children.unshift(value);},
    append(...values){this.children.push(...values);},setAttribute(key,value){this.attrs[key]=value;},
    addEventListener(event,fn){this[event]=fn;}});
  const gacha=node();
  let locale='ja', children=false, pending;
  const document={getElementById:id=>id==='gacha'?gacha:null,createElement:node,readyState:'complete',
    addEventListener:(name,fn)=>events.set(name,fn),body:{classList:{contains:()=>children}}};
  const MushiverseCoins={async openShop(value){nativeCalls.push(value);},async closeShop(){}};
  const window={user:{id:'a'},Capacitor:{isNativePlatform:()=>native,Plugins:{MushiverseCoins}},
    db:{auth:{getSession:()=>new Promise(resolve=>pending=resolve)}}};
  class MutationObserver{observe(){}}
  runInNewContext(script,{document,window,MutationObserver,globalPreferredLanguage:()=>locale,localStorage:{getItem:()=>null}});
  return {section:gacha.children[0],events,nativeCalls,setLocale(value){locale=value;events.get('mushiverse:language-changed')?.();},
    respond(session){pending({data:{session}});},kids(){children=true;}};
}

test('coin-shop entry explains that opening products does not purchase, and changes language in place',async()=>{
  const app=shop(), {section}=app;
  const [title,hint,open,status]=section.children;
  assert.equal(section.attrs['aria-labelledby'],title.id);
  assert.equal(open.attrs['aria-describedby'],hint.id);
  assert.match(hint.textContent,/購入されません/);
  const labels=new Set();
  for(const locale of ['ja','en','ko','zh-Hans','zh-Hant','es','fr','de']){
    app.setLocale(locale); assert.equal(section.lang,locale);labels.add(open.textContent+hint.textContent);
  }
  assert.equal(labels.size,8);
  const login=open.click();
  app.respond(null);await login;
  assert.match(status.textContent,/Melde dich/);
  app.setLocale('en');
  assert.match(status.textContent,/Sign in/);
  assert.deepEqual(app.nativeCalls,[]);
  const view=open.click();
  app.respond({access_token:'test-token',user:{id:'a'}});await view;
  assert.equal(app.nativeCalls.length,1);assert.equal(app.nativeCalls[0].userID,'a');
});

test('shop stays absent on the web and cannot reopen after an account or kids-mode change',async()=>{
  assert.equal(shop({native:false}).section,undefined);
  const app=shop(), open=app.section.children[2];
  const old=open.click();
  app.events.get('mushiverse:profile-account')();
  app.respond({access_token:'test-token',user:{id:'a'}});await old;
  assert.deepEqual(app.nativeCalls,[]);
  app.kids();await open.click();
  assert.deepEqual(app.nativeCalls,[]);
});
