import assert from 'node:assert/strict';
export const TRACKS={
 selection:{name:'mushiverse_dark_metal_edm_preview.wav',bytes:1209644,duration:27.428571,digest:'856e96dd4e1b029e0df1515c868bcf3e6fc5e5d97838722095bdc0d2034971fd'},
 normal:{name:'mushiverse_battle_dark_metal_edm_v1.wav',bytes:1323044,duration:30,digest:'e7bda7ee6a869740b0bf2ad5edc1e9bc160972dd86812fb6b6e5b70c7d02379c'},
 crisis:{name:'mushiverse_last_stand_metal_edm_preview.wav',bytes:996184,duration:22.588209,digest:'a3b281dcaa52606991b841a2be5900a7a30a22b3742315fb5e9e6340c885d882'},
 boss:{name:'mushiverse-dread-arena.mp3',bytes:848918,duration:35.343673,digest:'1d79a32eed03c520a47d319504ae5a003a3c34ce17a86b0573db25172715d7de'}
};
export const flush=()=>new Promise(resolve=>setImmediate(resolve));
export async function harness(id,run,{pending=false,throwFirstResume=false,deferredFetch=false,deferredDecode=false,decodeFailure=false,badSize=false}={}){
 const saved={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch};
 const sources=[],notes=[],fetches=[],resumes=[],fetchResolvers=[],decodeResolvers=[],gains=[],prefs=new Map([['mushiverse-battle-volume','0.75']]);
 let contexts=0,attempts=0,decodes=0;
 const param=()=>({values:[],targets:[],setValueAtTime(v,t){this.values.push([v,t])},exponentialRampToValueAtTime(){},setTargetAtTime(v,t,tc){this.targets.push([v,t,tc])},cancelScheduledValues(){}});
 const ctx={state:pending?'suspended':'running',currentTime:1,destination:{},
  createGain(){const node={gain:param(),connect(output){this.output=output},disconnect(){this.disconnected=true}};gains.push(node);return node;},
  createBufferSource(){const src={starts:0,stops:0,connect(output){this.output=output},disconnect(){this.disconnected=true},start(){this.starts++},stop(){this.stops++}};sources.push(src);return src;},
  createOscillator(){return {frequency:param(),connect(){},disconnect(){},start(){notes.push(this)},stop(){this.stopCount=(this.stopCount||0)+1}}},
  decodeAudioData(input){decodes++;const track=Object.values(TRACKS).find(t=>t.bytes===input.byteLength);assert.ok(track);
   if(decodeFailure)return Promise.reject(Error('decoder unavailable'));
   const decoded={duration:track.duration,track:track.name};
   if(deferredDecode)return new Promise(resolve=>decodeResolvers.push(()=>resolve(decoded)));
   return Promise.resolve(decoded);
  },
  suspend(){this.state='suspended';return Promise.resolve();},
  resume(){attempts++;if(throwFirstResume&&attempts===1)throw Error('iOS synchronous resume rejection');if(!pending){this.state='running';return Promise.resolve();}return new Promise(resolve=>resumes.push(()=>{this.state='running';resolve()}));}
 };
 try{
  globalThis.window={AudioContext:class{constructor(){contexts++;return ctx}},localStorage:{getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,String(v))}};
  globalThis.document={hidden:false};
  globalThis.fetch=(url,options={})=>{
   const track=Object.values(TRACKS).find(t=>String(url).endsWith('/assets/audio/'+t.name));assert.ok(track,'only approved local track may be fetched');
   fetches.push({url:String(url),track:track.name,signal:options.signal});
   const response={ok:true,arrayBuffer:async()=>new ArrayBuffer(badSize?12:track.bytes)};
   if(deferredFetch)return new Promise(resolve=>fetchResolvers.push(()=>resolve(response)));
   return Promise.resolve(response);
  };
  const mod=await import('../../js/battle-sfx.mjs?approved-'+id);
  await run({mod,ctx,sources,notes,fetches,resumes,gains,prefs,fetchResolvers,decodeResolvers,contexts:()=>contexts,decodes:()=>decodes});
  mod.stopBattleSfx();
 }finally{
  if(saved.window===undefined)delete globalThis.window;else globalThis.window=saved.window;
  if(saved.document===undefined)delete globalThis.document;else globalThis.document=saved.document;
  globalThis.fetch=saved.fetch;
 }
}
