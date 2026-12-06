import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';

test('a single draw and a ten-draw keep their first-discovery badges and ignore duplicate activations', () => {
  const html=readFileSync('www/index.html','utf8');
  const code=html.slice(html.indexOf('function draw(n){'),html.indexOf('function installGachaCrank(){'));
  const elements=new Map();
  const create=tag=>({
   tag,dataset:{},children:[],style:{setProperty(){}},
   classList:{add(){},contains:k=>k==='forceReduce'},setAttribute(){},focus(){},
   append(...v){this.children.push(...v);for(const el of v)if(el.id)elements.set(el.id,el)},
   before(){},replaceChildren(...nodes){this.children=nodes},remove(){elements.delete(this.id)},
   querySelector(){return create('span')},addEventListener(){},
  });
  const document={body:create('body'),activeElement:create('button'),createElement:create,getElementById:id=>elements.get(id),addEventListener(){},removeEventListener(){},dispatchEvent(){}};
  const window={mushiverseCardArt:()=>create('div')};
  const state={coins:500,tickets:0,cards:[],history:[]};
  let i=0;
  const ctx={window,document,state,working:false,render(){},save:()=>true,COST:50,el:()=>null,pick:()=>({name:i++%2?'B':'A',rarity:'N'}),displayCards:cards=>cards,Event,CustomEvent,message(){},clearTimeout,clearInterval};
  runInNewContext(code+'\ndraw(1);draw(1);',ctx);
  assert.equal(state.coins,450);
  assert.equal(state.cards.length,1);
  function badges(){
   const inner=elements.get('mv88Reveal').children[0];
   return inner.children.find(n=>n.className==='mv88Results').children.map(c=>c.children.some(n=>n.className==='mv88New'));
  }
  assert.deepEqual(Array.from(badges()),[true]);
  window.mvCloseGachaReveal();
  runInNewContext('draw(10);draw(10);',ctx);
  assert.deepEqual(Array.from(badges()),[true,false,false,false,false,false,false,false,false,false]);
  assert.equal(state.coins,0);
  assert.equal(state.cards.length,11);
  assert.equal(state.history.length,2);
  assert.ok(state.cards.every(c=>!('isNew' in c)));
});
