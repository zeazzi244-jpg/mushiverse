// Fixture-only Web Audio observations. Real local assets are fetched/decoded/played unchanged.
(()=>{
 const specs={"selection":["assets/audio/mushiverse_dark_metal_edm_preview.wav",27.428571,1,1209644,"856e96dd4e1b029e0df1515c868bcf3e6fc5e5d97838722095bdc0d2034971fd"],"normal":["assets/audio/mushiverse_battle_dark_metal_edm_v1.wav",30,1,1323044,"e7bda7ee6a869740b0bf2ad5edc1e9bc160972dd86812fb6b6e5b70c7d02379c"],"crisis":["assets/audio/mushiverse_last_stand_metal_edm_preview.wav",22.588209,1,996184,"a3b281dcaa52606991b841a2be5900a7a30a22b3742315fb5e9e6340c885d882"],"boss":["assets/audio/mushiverse-dread-arena.mp3",35.343673,2,848918,"1d79a32eed03c520a47d319504ae5a003a3c34ce17a86b0573db25172715d7de"],"iron":["assets/audio/mushiverse-iron-vault.mp3",53.333333,2,1281546,"4c3742333df169e12d7702d20ef1d71e3367f66fb8d073ccb5a70928fdb555a9"],"fusion":["assets/audio/mushiverse-gacha-guitar-edm-fusion-v4.mp3",82.285708,2,1317932,"5cc9908867a9e6aa2d1dc749aded824a1fe5857c70cf036dcc6685fe673e6ae1"],"shadow":["assets/audio/mushiverse-shadow-archive.mp3",57.6,2,1383746,"d13fd068167d881c25d8c6a0b7be6ef2c269f8bf90fc6736e000662f39a468bd"]},qa={specs,loads:[],hashes:[],decodes:[],starts:[],stops:[],active:new Map(),overlaps:[],unknownLoops:[],lucky:new Set(),luckyStarts:[],luckyStops:0,luckyBuffers:new Set(),hidden:false};
 window.qaApprovedAudio=qa;
 const named=url=>{try{const u=new URL(String(url),location.href);if(u.origin!==location.origin)return null;return Object.keys(specs).find(name=>u.pathname.endsWith('/'+specs[name][0]))||null;}catch{return null}};
 const byBuffer=new WeakMap(),byBytes=new WeakMap(),byResponse=new WeakMap(),outputs=new WeakMap(),createdLucky=new WeakSet();
 const create=AudioContext.prototype.createBuffer;
 AudioContext.prototype.createBuffer=function(channels,frames,rate){const b=create.call(this,channels,frames,rate);if(channels===2&&rate===12000&&Math.abs(b.duration-17.777777)<.002)createdLucky.add(b);return b;};
 const fetchOriginal=window.fetch.bind(window);
 window.fetch=async function(url,...args){
  const name=named(url instanceof Request?url.url:url);
  const result=await fetchOriginal(url,...args);
  if(name){qa.loads.push({name,url:result.url,status:result.status});byResponse.set(result,name);}
  return result;
 };
 const read=Response.prototype.arrayBuffer;
 Response.prototype.arrayBuffer=async function(...args){
  const buffer=await read.apply(this,args),name=byResponse.get(this);
  if(name){
   byBytes.set(buffer,name);
   const size=buffer.byteLength;
   // Take digest before decodeAudioData detaches this ArrayBuffer.
   const digest=crypto.subtle.digest('SHA-256',buffer.slice(0));
   digest.then(data=>{const hash=Array.from(new Uint8Array(data),n=>n.toString(16).padStart(2,'0')).join('');qa.hashes.push({name,size,hash,ok:size===specs[name][3]&&hash===specs[name][4]});});
  }
  return buffer;
 };
 const decode=AudioContext.prototype.decodeAudioData;
 AudioContext.prototype.decodeAudioData=function(bytes,...args){
  const fetched=byBytes.get(bytes),result=decode.call(this,bytes,...args);
  result?.then?.(buffer=>{
   const inferred=Object.keys(specs).find(name=>Math.abs(buffer.duration-specs[name][1])<.08&&buffer.numberOfChannels===specs[name][2]);
   const name=fetched||inferred;
   if(name){
    byBuffer.set(buffer,name);
    const observed={name,fetched:fetched||null,duration:buffer.duration,channels:buffer.numberOfChannels,expected:Math.abs(buffer.duration-specs[name][1])<.08&&buffer.numberOfChannels===specs[name][2]};
    if(name==='iron'||name==='fusion'||name==='shadow'){
      let seam=0,sum=0,count=0,peak=0;
      for(let c=0;c<buffer.numberOfChannels;c++){
        const samples=buffer.getChannelData(c);seam=Math.max(seam,Math.abs(samples[0]-samples.at(-1)));
        for(let i=0;i<samples.length;i+=31){const v=samples[i];sum+=v*v;count++;peak=Math.max(peak,Math.abs(v));}
      }
      observed.seam=seam;observed.rms=Math.sqrt(sum/count);observed.peak=peak;
      observed.expected=observed.expected&&seam<(name==='shadow'?.08:.05)&&observed.rms>.05&&peak<1;
    }
    qa.decodes.push(observed);
   }
  }).catch(()=>{});
  return result;
 };
 const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop,connect=AudioBufferSourceNode.prototype.connect;
 AudioBufferSourceNode.prototype.connect=function(output,...args){outputs.set(this,output);return connect.call(this,output,...args)};
 AudioBufferSourceNode.prototype.start=function(...args){
  const result=start.apply(this,args);if(!this.loop)return result;
  const b=this.buffer,name=byBuffer.get(b);
  if(!name&&createdLucky.has(b)){
   let sum=0,count=0,peak=0;
   for(let c=0;c<b.numberOfChannels;c++){const data=b.getChannelData(c);for(let i=0;i<data.length;i+=31){const v=data[i];sum+=v*v;count++;peak=Math.max(peak,Math.abs(v));}}
   qa.lucky.add(this);qa.luckyBuffers.add(b);qa.luckyStarts.push({duration:b.duration,channels:b.numberOfChannels,sampleRate:b.sampleRate,rms:Math.sqrt(sum/count),peak,loop:this.loop});
   return result;
  }
  if(!name){if(document.querySelector('.mvBattleV1Dialog[open]'))qa.unknownLoops.push({duration:b?.duration,channels:b?.numberOfChannels});return result;}
  const gain=outputs.get(this)?.gain?.value??null;
  qa.starts.push({name,duration:b.duration,channels:b.numberOfChannels,loop:this.loop,loopStart:this.loopStart,loopEnd:this.loopEnd,gain});
  qa.active.set(this,name);if(qa.active.size>1)qa.overlaps.push([...qa.active.values()]);
  return result;
 };
 AudioBufferSourceNode.prototype.stop=function(...args){const result=stop.apply(this,args);if(qa.lucky.delete(this))qa.luckyStops++;const name=qa.active.get(this);if(name){qa.active.delete(this);qa.stops.push(name);}return result;};
 qa.luckyLevel=()=>Math.max(0,...Array.from(qa.lucky,s=>outputs.get(s)?.gain?.value||0));
 qa.luckyVerified=()=>qa.luckyStarts.length>0&&qa.luckyStarts.every(x=>x.loop&&x.channels===2&&x.sampleRate===12000&&Math.abs(x.duration-17.777777)<.002&&x.rms>.005&&x.peak>.03);
 qa.names=()=>Array.from(qa.active.values()).sort();
 qa.level=name=>Math.max(0,...Array.from(qa.active).filter(([,n])=>n===name).map(([source])=>outputs.get(source)?.gain?.value||0));
 qa.count=(name,events=qa.starts)=>events.filter(e=>(typeof e==='string'?e:e.name)===name).length;
 qa.verified=name=>qa.hashes.some(e=>e.name===name&&e.ok)&&qa.decodes.some(e=>e.name===name&&e.fetched===name&&e.expected);
 qa.clean=()=>qa.overlaps.length===0&&qa.hashes.every(e=>e.ok)&&qa.decodes.every(e=>e.expected)&&qa.unknownLoops.length===0&&qa.starts.every(e=>e.loop&&e.loopStart===0&&(e.loopEnd===0||Math.abs(e.loopEnd-e.duration)<.01));
 Object.defineProperty(document,'hidden',{configurable:true,get:()=>qa.hidden});
 qa.setHidden=value=>{qa.hidden=value;document.dispatchEvent(new Event('visibilitychange'));};
})();
