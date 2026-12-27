(() => {
  let context, timer, endTimer, step=0;
  const melody=[196,247,294,392,330,294,247,220,196,262,330,392,349,294,262,220];
  function stop() {
    clearTimeout(endTimer);
    clearInterval(timer);
    timer=null;
    const old=context;
    context=null;
    if(old) {
      old.close().catch(()=>{});
      document.dispatchEvent(new CustomEvent('mushiverse:duel-sound',{detail:false}));
    }
  }
  function volume(kind='sfx') {
    try {
      if(localStorage.getItem('mushiverse-display-mode-v1')==='kids') return 0;
      const bgm=localStorage.getItem('mushiverse-global-bgm-enabled-v1'),sfx=localStorage.getItem('mushiverse-global-sfx-enabled-v1');
      const master=kind==='bgm'?bgm:sfx;
      if(master==='false')return 0;
      if(master==null&&(kind!=='bgm'||sfx==null)&&(localStorage.getItem('mushiverse-tap-sounds-enabled')==='false'||localStorage.getItem('mushiverse-gacha-mute')==='true')) return 0;
      if(kind==='bgm'&&(bgm!=null||sfx!=null))return .5;
      const stored=localStorage.getItem('mushiverse-gacha-volume');
      return stored===null?0.5:Math.min(1,Math.max(0,Number(stored)||0));
    } catch {return 0;}
  }
  function note(hz,length,delay=0,loudness=0.045,kind='sfx') {
    if(!context||document.hidden||!volume(kind)) return;
    const t=context.currentTime+delay;
    const osc=context.createOscillator(), gain=context.createGain();
    osc.type='triangle'; osc.frequency.value=hz;
    gain.gain.setValueAtTime(0.0001,t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002,loudness*volume(kind)),t+0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001,t+length);
    osc.connect(gain);gain.connect(context.destination);
    osc.onended=()=>{osc.disconnect();gain.disconnect()};
    osc.start(t);osc.stop(t+length);
  }
  function start() {
    if(endTimer) {stop();endTimer=null;}
    if(context||document.hidden||(!volume('bgm')&&!volume()))return;
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    try {
      context=new Audio();
      const active=context;
      document.dispatchEvent(new CustomEvent('mushiverse:duel-sound',{detail:true}));
      active.resume().catch(()=>{if(context===active)stop()});
      step=0;
      const beat=()=>{if(document.hidden||(!volume('bgm')&&!volume()))return stop();const i=step++;note(melody[i%melody.length],.22,0,.055,'bgm');if(i%2===0)note(melody[i%melody.length]/2,.24,0,.028,'bgm');if(i%4===2)note(98,.09,0,.025,'bgm');};
      beat();timer=setInterval(beat,300);
    } catch {stop();}
  }
  function cue(win,skill,finished,received=false) {
    if(!context)return;
    const phrase=finished?(win?[392,494,587,784]:[349,294,233,175]):received?[196,131]:skill?[330,494,660]:[247,330];
    if(finished){clearInterval(timer);endTimer=setTimeout(stop,700);}
    phrase.forEach((hz,i)=>note(hz,0.18,i*0.10,0.07));
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  window.addEventListener('pagehide',stop);
  window.mushiverseDuelSound={start,stop,cue};
})();
