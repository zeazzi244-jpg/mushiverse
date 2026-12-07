import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync('www/js/screen-ambience.js','utf8');
const html=readFileSync('www/index.html','utf8');
const key='mushiverse-screen-ambience';
function harness({on=false,defer=false}={}) {
  const listeners=new Map(), lifecycle=new Map(), watchers=[], buffers=[], sources=[];
  const store=new Map(on?[[key,'true']]:[]);
  let created=0, resolve, resumed=0;
  const document={
    readyState:'complete', documentElement:{lang:'ja'}, hidden:false,
    body:{dataset:{screen:'gacha'},classList:{contains:()=>false}},
    head:{append(){}}, addEventListener:(name,fn)=>listeners.set(name,fn),
    getElementById:id=>sections[id],
    createElement(){return {setAttribute(k,v){this[k]=v},addEventListener(_name,fn){this.tap=fn}}}
  };
  const node=()=>({connect(){},disconnect(){}});
  const sections=Object.fromEntries(['gacha','post','map','mvMembershipStatus'].map(id=>[id,{
    querySelector(){return null},prepend(button){this.button=button}
  }]));
  class Context {
    constructor(){created++;this.state=defer?'suspended':'running';this.currentTime=4;}
    resume(){resumed++;return new Promise(r=>{resolve=()=>{this.state='running';r()}});}
    createBuffer(channels,length,rate){const uncompressed=Array.from({length:channels},()=>new Float32Array(length));const buffer={channels,length,rate,samples:uncompressed[0],getChannelData:index=>uncompressed[index]};buffers.push(buffer);return buffer;}
    createBufferSource(){const source={...node(),starts:0,stops:[],start(){this.starts++},stop(at){this.stops.push(at)}};sources.push(source);return source;}
    createGain(){return {...node(),gain:{setValueAtTime(){},linearRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}}};}
  }
  runInNewContext(source,{window:{AudioContext:Context,addEventListener:(name,fn)=>lifecycle.set(name,fn)},
    document,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
    MutationObserver:class{constructor(fn){watchers.push(fn)} observe(){}}});
  return {document,buffers,sources,store,sections,lifecycle,
    created:()=>created,resumed:()=>resumed,unlock:()=>resolve(),
    send:(event,attrs)=>listeners.get(event)(attrs),go(screen){document.body.dataset.screen=screen;watchers.forEach(fn=>fn());}};
}

test('app wires an opt-in ambience toggle and uses different bounded offline samples for each requested screen',()=>{
  assert.equal(html.split('<script src="js/screen-ambience.js"></script>').length,2);
  const app=harness();
  app.send('click',{isTrusted:true});
  assert.equal(app.created(),0);
  assert.equal(app.sections.gacha.button['aria-pressed'],'false');
  app.sections.gacha.button.tap({isTrusted:true});
  assert.equal(app.store.get(key),'true');
  assert.ok(Object.values(app.sections).every(s=>s.button['aria-pressed']==='true'));
  app.go('post'); app.go('map');
  assert.equal(app.created(),1);
  assert.equal(app.buffers.length,3);
  assert.equal(new Set(app.buffers.map(b=>b.samples[24055])).size,3);
  for(const b of app.buffers){
    assert.equal(Math.abs(b.samples[0]),0);
    assert.ok(b.samples.some(v=>Math.abs(v)>.025));
    assert.ok(b.samples.every(v=>Number.isFinite(v)&&Math.abs(v)<.55));
  }
  assert.ok(app.sources.every(s=>s.loop&&s.starts===1));
  app.go('post'); assert.equal(app.buffers.length,3);
  app.go('collection'); assert.ok(app.sources.at(-1).stops.length);
});

test('backgrounding, page restoration and draw sounds never leave ambience playing behind a draw',()=>{
  const app=harness({on:true});
  app.send('click',{isTrusted:true});
  app.send('mushiverse:gacha-audio-start');
  assert.ok(app.sources[0].stops.length);
  app.document.hidden=true; app.send('visibilitychange');
  app.document.hidden=false; app.send('visibilitychange');
  assert.equal(app.sources.length,1);
  app.send('mushiverse:gacha-audio-close'); assert.equal(app.sources.length,2);
  app.lifecycle.get('pagehide')(); assert.ok(app.sources[1].stops.length);
  app.go('map'); assert.equal(app.sources.length,2);
  app.lifecycle.get('pageshow')(); assert.equal(app.sources.length,3);
  app.sections.map.button.tap({isTrusted:true}); assert.ok(app.sources[2].stops.length);
  app.go('gacha'); assert.equal(app.sources.length,3);
});

test('untrusted or delayed gesture resumes never play a former screen or duplicate a loop',async()=>{
  const app=harness({on:true,defer:true});
  app.send('click',{isTrusted:false}); assert.equal(app.created(),0);
  app.send('click',{isTrusted:true}); app.send('click',{isTrusted:true});
  assert.equal(app.resumed(),1);
  app.go('map');
  app.document.hidden=true; app.send('visibilitychange');
  app.unlock(); await Promise.resolve();
  assert.equal(app.sources.length,0);
  app.document.hidden=false; app.send('visibilitychange');
  assert.equal(app.sources.length,1);
  assert.ok(app.sources[0].buffer.samples[24055]!==0);
  app.send('click',{isTrusted:true});
  assert.equal(app.sources.length,1);
});

test('stereo atmosphere differs between ears with silent loop joins and at most five MiB for all tracks',()=>{
  const app=harness({on:true});
  app.send('click',{isTrusted:true});
  app.go('post'); app.go('map');
  let bytes=0;
  for(const buffer of app.buffers){
    assert.equal(buffer.channels,2);
    const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
    bytes+=left.byteLength+right.byteLength;
    assert.ok(left.some((sample,i)=>Math.abs(sample-right[i])>.005));
    for(const samples of [left,right]){
      assert.equal(Math.abs(samples[0]),0);
      assert.equal(Math.abs(samples.at(-1)),0);
      assert.ok(samples.every(v=>Number.isFinite(v)&&Math.abs(v)<.55));
      assert.ok(Math.sqrt(samples.reduce((total,v)=>total+v*v,0)/samples.length)>.009);
    }
  }
  assert.ok(bytes<5*1024*1024);
});
