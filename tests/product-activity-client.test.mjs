import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source = readFileSync(new URL('../js/product-activity.js', import.meta.url),'utf8');
function client({available=true, allowed=false, online=true, stored}={}) {
  const handlers=new Map();
  const calls=[];
  let pane;
  const el=()=>({
    hidden:false,children:[],
    append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;},
    addEventListener(name,fn){this[name]=fn;},
    setAttribute(){}
  });
  const opts=new Map(stored?[['mushiverse-usage-choice:alice',stored]]:[]);
  const navigator={onLine:online};
  const window={
    user:{id:'alice'},
    addEventListener(name,fn){handlers.set(name,fn);},
    db:{
      auth:{getSession:async()=>({data:{session:{user:{id:window.user.id}}}})},
      async rpc(name,args){
        calls.push([name,args]);
        if(name==='mushiverse_activity_preferences')return {data:{available,allowed}};
        if(name==='set_mushiverse_activity_consent'){allowed=args.p_allowed;return {data:true};}
        return {data:true};
      }
    }
  };
  const settings={after(node){pane=node;}};
  const document={
    readyState:'loading',hidden:false,body:{classList:{contains:()=>false}},
    getElementById(id){return id==='appSettings'?settings:pane;},
    createElement:el,
    addEventListener(name,fn){handlers.set(name,fn);}
  };
  runInNewContext(source,{window,document,navigator,queueMicrotask,
    localStorage:{getItem:key=>opts.get(key)??null,setItem:(key,v)=>opts.set(key,v)}});
  return {calls,navigator,get pane(){return pane;},fire:name=>handlers.get(name)()};
}

test('disabled activity collection hides opt-in and sends no usage',async()=>{
  const app=client({available:false});
  await app.fire('DOMContentLoaded');
  assert.equal(app.pane.hidden,true);
  assert.deepEqual(app.calls.map(([name])=>name),['mushiverse_activity_preferences']);
});

test('the server consent state replaces a stale opt-in on another device',async()=>{
  const app=client({available:true,allowed:false,stored:'yes'});
  await app.fire('DOMContentLoaded');
  assert.equal(app.pane.children[0].children[0].checked,false);
  assert.deepEqual(app.calls.map(([name])=>name),['mushiverse_activity_preferences']);
});

test('offline consent withdrawal is replayed before any later usage',async()=>{
  const app=client({online:false,allowed:true,stored:'yes'});
  await app.fire('DOMContentLoaded');
  const checkbox=app.pane.children[0].children[0];
  assert.equal(checkbox.checked,true);
  checkbox.checked=false;
  await checkbox.change();
  app.navigator.onLine=true;
  await app.fire('online');
  assert.equal(app.calls[0][0],'set_mushiverse_activity_consent');
  assert.equal(app.calls[0][1].p_allowed,false);
  assert.ok(app.calls.every(([name])=>name!=='record_mushiverse_activity_day'));
});
