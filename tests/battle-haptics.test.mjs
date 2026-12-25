import assert from 'node:assert/strict';
import test from 'node:test';

async function withHaptics(id,run,{native=false,reject=false,throwVibrate=false,unsupported=false}={}){
 const previous={window:globalThis.window,document:globalThis.document,nav:Object.getOwnPropertyDescriptor(globalThis,'navigator'),performance:Object.getOwnPropertyDescriptor(globalThis,'performance')};
 const events=new Map(),windowEvents=new Map(),impacts=[],vibrations=[],classes=new Set();
 let reduced=false,time=1000;
 const document={hidden:false,body:{classList:{contains:k=>classes.has(k)}},addEventListener:(k,f)=>events.set(k,f)};
 const window={addEventListener:(k,f)=>windowEvents.set(k,f),matchMedia:()=>({matches:reduced})};
 if(native)window.Capacitor={Plugins:{MushiverseHaptics:{impact({kind}){impacts.push(kind);return reject?Promise.reject(Error('unavailable')):Promise.resolve();}}}};
 const navigator=unsupported?{}:{vibrate(pattern){if(throwVibrate)throw Error('not allowed');vibrations.push(pattern);return true;}};
 try{
  globalThis.window=window;globalThis.document=document;
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:navigator});
  Object.defineProperty(globalThis,'performance',{configurable:true,value:{now:()=>time}});
  const mod=await import('../js/battle-haptics.mjs?'+id);
  await run({mod,document,events,windowEvents,impacts,vibrations,classes,addTime:ms=>time+=ms,reduce:()=>{reduced=true;}});
  mod.stopBattleHaptics();
 }finally{
  if(previous.window===undefined)delete globalThis.window;else globalThis.window=previous.window;
  if(previous.document===undefined)delete globalThis.document;else globalThis.document=previous.document;
  if(previous.nav)Object.defineProperty(globalThis,'navigator',previous.nav);else delete globalThis.navigator;
  if(previous.performance)Object.defineProperty(globalThis,'performance',previous.performance);else delete globalThis.performance;
 }
}

test('native haptics use one distinct immediate pulse, prefer bridge, and rate-limit duplicates',async()=>{
 await withHaptics('native',({mod,impacts,vibrations,addTime})=>{
  assert.equal(mod.battleHaptic('medium'),true);
  assert.equal(mod.battleHaptic('heavy'),false);
  addTime(180);
  assert.equal(mod.battleHaptic('heavy'),true);
  addTime(180);
  assert.equal(mod.battleHaptic('light'),true);
  assert.deepEqual(impacts,['medium','heavy','light']);
  mod.stopBattleHaptics();assert.deepEqual(vibrations,[]);
 },{native:true});
});

test('hidden, reduced motion, eco and invalid kinds never trigger feedback',async()=>{
 await withHaptics('quiet',({mod,document,impacts,classes,addTime,reduce})=>{
  assert.equal(mod.battleHaptic('unknown'),false);
  document.hidden=true;assert.equal(mod.battleHaptic('heavy'),false);document.hidden=false;
  classes.add('forceReduce');assert.equal(mod.battleHaptic('heavy'),false);classes.clear();
  classes.add('mvGachaEco');assert.equal(mod.battleHaptic('heavy'),false);classes.clear();
  reduce();assert.equal(mod.battleHaptic('heavy'),false);
  addTime(180);assert.deepEqual(impacts,[]);
 },{native:true});
});

test('close, background and pagehide stop an active fallback, not expired or unrelated vibration',async()=>{
 await withHaptics('fallback',({mod,document,events,windowEvents,vibrations,addTime})=>{
  assert.equal(mod.battleHaptic('medium'),true);
  events.get('mushiverse:battle-audio-close')();
  assert.deepEqual(vibrations,[28,0]);
  addTime(180);mod.battleHaptic('heavy');document.hidden=true;events.get('visibilitychange')();
  assert.deepEqual(vibrations,[28,0,48,0]);
  document.hidden=false;addTime(180);mod.battleHaptic('light');windowEvents.get('pagehide')();
  assert.deepEqual(vibrations,[28,0,48,0,12,0]);
  addTime(180);mod.battleHaptic('heavy');addTime(60);mod.stopBattleHaptics();
  assert.equal(vibrations.at(-1),48,'the completed pulse should not cancel a later gacha vibration');
 });
});

test('unsupported or rejected native and browser vibration are safe without double fallback',async()=>{
 await withHaptics('reject',async({mod,impacts,vibrations})=>{
  assert.equal(mod.battleHaptic('heavy'),true);
  await Promise.resolve();
  assert.deepEqual(impacts,['heavy']);assert.deepEqual(vibrations,[]);
 },{native:true,reject:true});
 await withHaptics('unsupported',({mod})=>assert.equal(mod.battleHaptic('medium'),false),{unsupported:true});
 await withHaptics('throws',({mod})=>assert.equal(mod.battleHaptic('medium'),false),{throwVibrate:true});
});
