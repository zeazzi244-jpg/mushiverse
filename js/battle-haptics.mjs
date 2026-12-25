// One synchronized impulse at each confirmed card contact. Reuse the existing
// native Capacitor bridge; browsers without haptics simply do nothing.
const pulseMs=Object.freeze({light:12,medium:28,heavy:48});
const MIN_PULSE_GAP_MS=180;
let fallbackUntil=0,lastPulseAt=-Infinity;
const now=()=>globalThis.performance?.now?.()??Date.now();

function quiet(){
 try{
  const classes=document.body?.classList;
  return document.hidden||classes?.contains('forceReduce')||classes?.contains('mvGachaEco')||
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches===true;
 }catch{return true;}
}

export function battleHaptic(kind){
 if(!Object.prototype.hasOwnProperty.call(pulseMs,kind)||quiet())return false;
 const t=now();
 if(t-lastPulseAt<MIN_PULSE_GAP_MS)return false;
 try{
  const native=window.Capacitor?.Plugins?.MushiverseHaptics;
  if(typeof native?.impact==='function'){
   // Native plugin also enforces accessibility, low-power mode, active app,
   // and a shared rate limit. Do not vibrate twice if a promise is rejected.
   Promise.resolve(native.impact({kind})).catch(()=>{});
   lastPulseAt=t;
   return true;
  }
  if(typeof navigator.vibrate!=='function')return false;
  if(navigator.vibrate(pulseMs[kind])===true){
    fallbackUntil=t+pulseMs[kind];lastPulseAt=t;return true;
  }
 }catch{/* Optional feedback never interrupts battle. */}
 return false;
}

export function stopBattleHaptics(){
 // The native impulse is immediate and not queued. Cancel only an active
 // browser pulse we initiated so the gacha's feedback is left alone.
 const active=fallbackUntil>now();
 fallbackUntil=0;
 if(active)try{navigator.vibrate?.(0);}catch{}
}

if(typeof document!=='undefined'){
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopBattleHaptics();});
 document.addEventListener('mushiverse:battle-audio-close',stopBattleHaptics);
}
if(typeof window!=='undefined')window.addEventListener('pagehide',stopBattleHaptics);
