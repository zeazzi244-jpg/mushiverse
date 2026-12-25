import test from 'node:test';
import assert from 'node:assert/strict';

// Observe actual Web Audio scheduling, envelopes, volume, and cancellation.
async function withAudio(id,run,{state='running',deferred=false}={}){
 const prevW=globalThis.window,prevD=globalThis.document,notes=[],stops=[];
 const prefs=new Map();let completeResume,constructed=0;
 const parameter=()=>({
   events:[],setValueAtTime(value,time){this.events.push({value,time});},
   exponentialRampToValueAtTime(value,time){this.events.push({value,time});}
 });
 const ctx={state,currentTime:10,destination:{},
   createOscillator(){
    const osc={frequency:parameter(),connect(gain){this.gainNode=gain;},
     disconnect(){},start(t){notes.push({type:this.type,start:t,frequency:this.frequency.events[0].value,
     peak:Math.max(...this.gainNode.gain.events.map(e=>e.value)),osc:this});},
     stop(t){stops.push(t);}};
    return osc;
   },
   createGain(){return {gain:parameter(),connect(){},disconnect(){}};},
   resume(){return deferred?new Promise(resolve=>{completeResume=()=>{this.state='running';resolve();};}):Promise.resolve().then(()=>{this.state='running';});},
   suspend(){this.state='suspended';return Promise.resolve();}
 };
 try{
  globalThis.window={localStorage:{getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,v)},
    webkitAudioContext:class{constructor(){constructed++;return ctx;}}};
  globalThis.document={hidden:false};
  const mod=await import('../js/battle-sfx.mjs?rarity-'+id);
  const clear=()=>{for(const n of notes)n.osc.onended?.();notes.length=0;stops.length=0;};
  await run({mod,ctx,prefs,notes,stops,clear,constructed:()=>constructed,resume:()=>completeResume()});
  mod.stopBattleSfx();
 }finally{if(prevW===undefined)delete globalThis.window;else globalThis.window=prevW;if(prevD===undefined)delete globalThis.document;else globalThis.document=prevD;}
}

test('five card rarity reveals have distinct compact timbres and one context',async()=>{
 await withAudio('appearance',({mod,notes,clear,constructed})=>{
  const signatures=[];
  for(const [rarity,count] of [['N',1],['R',1],['SR',2],['SSR',3],['LR',4]]){
   mod.battleCardSfx('card-appear',rarity,.18);
   assert.equal(notes.length,count);
   assert.ok(notes.every(x=>x.start>=10.18&&x.peak<=.062));
   signatures.push(notes.map(x=>x.frequency).join(','));
   clear();
  }
  assert.equal(new Set(signatures).size,5);
  assert.equal(constructed(),1);
  mod.battleCardSfx('card-appear','unknown');assert.equal(notes.length,1);
  assert.equal(notes[0].frequency,520);
 });
});

test('rarity attack and received have distinct accents, the special keeps its motion-specific impact',async()=>{
 await withAudio('impact',({mod,notes,clear})=>{
  mod.battleCardSfx('attack','SSR',.12);
  assert.equal(notes.length,4);assert.equal(notes[0].frequency,215);
  const attack=notes.slice(2).map(x=>x.frequency);
  assert.ok(notes.every(x=>x.start>=10.12));
  clear();
  mod.battleCardSfx('hit-received','SSR',.12);
  assert.equal(notes.length,4);assert.equal(notes[0].frequency,165);
  assert.ok(notes[2].frequency<attack[0]&&notes[3].frequency<attack[1]);
  clear();
  mod.battleCardSfx('special-thunder','LR',.12);
  assert.equal(notes.length,6);assert.equal(notes[0].frequency,1050);
  assert.ok(notes.slice(2).every(x=>x.start>=10.28&&x.peak<=.062));
  clear();
  mod.battleCardSfx('hit-dealt','N');
  assert.equal(notes.length,2);
  clear();
  mod.battleSfx('hit-dealt');assert.equal(notes.length,2);
 });
});

test('rarity extras are bounded, muted and background play are blocked, stopped sounds do not linger',async()=>{
 await withAudio('bounded',({mod,notes,ctx,prefs,stops,clear})=>{
  mod.battleCardSfx('card-appear','LR',0,99);
  mod.battleCardSfx('card-appear','LR',0,99);
  assert.equal(notes.length,6);assert.ok(notes.every(x=>x.peak<=.062));
  mod.stopBattleSfx();
  assert.equal(stops.length,12);assert.equal(ctx.state,'suspended');
  clear();
  ctx.state='running';prefs.set('mushiverse-battle-mute','true');
  mod.battleCardSfx('card-appear','LR');assert.equal(notes.length,0);
  prefs.set('mushiverse-battle-mute','false');
  globalThis.document.hidden=true;mod.battleCardSfx('special','LR');assert.equal(notes.length,0);
  globalThis.document.hidden=false;
  mod.battleCardSfx('invalid-event','LR');assert.equal(notes.length,0);
 });
});

test('rarity cues scale the battle volume once and pending iOS resume respects stop',async()=>{
 await withAudio('volume',({mod,notes,prefs,clear})=>{
  prefs.set('mushiverse-battle-volume','.1');
  mod.battleCardSfx('card-appear','R');const quiet=notes[0].peak;clear();
  prefs.set('mushiverse-battle-volume','.2');
  mod.battleCardSfx('card-appear','R');assert.ok(Math.abs(notes[0].peak-quiet*2)<1e-9);
 });
 await withAudio('ios',async({mod,notes,resume,ctx})=>{
  mod.battleCardSfx('card-appear','LR');
  mod.stopBattleSfx();
  resume();await Promise.resolve();
  assert.equal(notes.length,0);assert.equal(ctx.state,'suspended');
 },{state:'interrupted',deferred:true});
});