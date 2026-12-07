import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const source=readFileSync('www/js/gacha-haptics.js','utf8');
function harness({native=false}={}){
  const events=new Map(), windowEvents=new Map(), impacts=[], vibrations=[], classes=new Set();
  let osReduced=false;
  const document={hidden:false,body:{classList:{contains:k=>classes.has(k)}},addEventListener:(k,v)=>events.set(k,v)};
  const window={addEventListener:(k,v)=>windowEvents.set(k,v),matchMedia:()=>({matches:osReduced})};
  if(native)window.Capacitor={Plugins:{MushiverseHaptics:{impact({kind}){impacts.push(kind);return Promise.resolve()}}}};
  runInNewContext(source,{document,window,navigator:{vibrate(pattern){vibrations.push(pattern);return true}}});
  return {document,events,windowEvents,impacts,vibrations,classes,setReduced(){osReduced=true},
    hit:kind=>window.mushiverseGachaHaptic(kind)};
}
test('eco, system reduced motion, hidden and invalid requests never send native haptics',()=>{
  const a=harness({native:true});
  a.hit('unknown');a.hit('heavy');
  a.classes.add('mvGachaEco');a.hit('heavy');a.classes.clear();
  a.document.hidden=true;a.hit('heavy');a.document.hidden=false;
  a.setReduced();a.hit('heavy');
  assert.deepEqual(a.impacts,['heavy']);
  assert.deepEqual(a.vibrations,[]);
});
test('the browser heavy vibration tail cannot continue through close or background',()=>{
  const a=harness();
  a.hit('heavy');
  assert.deepEqual(Array.from(a.vibrations[0]),[40,35,65]);
  a.events.get('mushiverse:gacha-audio-close')();
  assert.equal(a.vibrations.at(-1),0);
  a.hit('medium');
  a.document.hidden=true;a.events.get('visibilitychange')();
  assert.equal(a.vibrations.at(-1),0);
  const count=a.vibrations.length;
  a.windowEvents.get('pagehide')();
  assert.equal(a.vibrations.length,count);
});
