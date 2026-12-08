/* Presentation effects for MUSHIVERSE gacha. Never determines results or charges coins. */
(()=>{'use strict';
// Script injection can happen more than once during WebView navigation or hot reload.
// A second observer would duplicate particle layers and reveal bursts.
if(window.__mvGachaSpectacleInitialized)return;
window.__mvGachaSpectacleInitialized=true;
const style=document.createElement('style');style.id='mvGachaSpectacleStyle';style.textContent=`
#mv88Reveal{--mvSpectacleColor:#83e9b8}
#mv88Reveal[data-phase="2"]{--mvSpectacleColor:#9cdeff}
#mv88Reveal[data-phase="3"]{--mvSpectacleColor:#efc97b}
#mv88Reveal.mv88-R{--mvSpectacleColor:#7dc5ff}
#mv88Reveal.mv88-SR{--mvSpectacleColor:#d0a2ff}
#mv88Reveal.mv88-SSR{--mvSpectacleColor:#ffe17d}
#mv88Reveal .mv88Stage{perspective:850px;isolation:isolate}
#mv88Reveal .mv88Stage:before{content:"";position:absolute;inset:12% 8%;border:2px solid var(--mvSpectacleColor);opacity:.45;border-radius:50%;box-shadow:0 0 36px var(--mvSpectacleColor),inset 0 0 45px #8afbd633;animation:mvSpectacleOrbit 4.8s linear infinite;transform:rotateX(66deg)}
#mv88Reveal .mv88Stage:after{content:"";position:absolute;bottom:9%;left:17%;right:17%;height:18px;border-radius:50%;background:var(--mvSpectacleColor);filter:blur(23px);opacity:.55;animation:mvSpectacleGlow 1.4s ease-in-out infinite alternate}
#mv88Reveal .mv88Capsule{font-size:clamp(95px,24vw,145px);z-index:2;transform-style:preserve-3d;text-shadow:0 0 32px var(--mvSpectacleColor);filter:drop-shadow(0 0 15px var(--mvSpectacleColor))}
#mv88Reveal[data-phase="2"] .mv88Capsule{animation:mvSpectacleCharge .8s ease-in-out infinite alternate}
#mv88Reveal[data-phase="3"] .mv88Capsule{animation:mvSpectacleAwaken 1.25s ease-in-out infinite}
#mv88Reveal .mv88Wait,#mv88Reveal .mvAwakeningLabel{z-index:2}
#mv88Reveal[hidden] .mvSpectacleParticle,#mv88Reveal[aria-hidden="true"] .mvSpectacleParticle,#mv88Reveal[hidden] .mv88Stage:before,#mv88Reveal[hidden] .mv88Stage:after,#mv88Reveal[aria-hidden="true"] .mv88Stage:before,#mv88Reveal[aria-hidden="true"] .mv88Stage:after,#mv88Reveal[hidden] .mv88Capsule,#mv88Reveal[aria-hidden="true"] .mv88Capsule{animation-play-state:paused!important}
#mv88Reveal.mvSpectacleSuspended .mvSpectacleParticle,#mv88Reveal.mvSpectacleSuspended .mv88Stage:before,#mv88Reveal.mvSpectacleSuspended .mv88Stage:after,#mv88Reveal.mvSpectacleSuspended .mv88Capsule{animation-play-state:paused!important}
#mv88Reveal.mvSpectacleHidden .mvSpectacleParticle,#mv88Reveal.mvSpectacleHidden .mv88Stage:before,#mv88Reveal.mvSpectacleHidden .mv88Stage:after,#mv88Reveal.mvSpectacleHidden .mv88Capsule{animation-play-state:paused!important}
#mv88Reveal .mvSpectacleParticles{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1}
#mv88Reveal .mvSpectacleParticle{position:absolute;left:var(--x);top:var(--y);width:var(--s);height:var(--s);border-radius:50%;background:var(--mvSpectacleColor);box-shadow:0 0 12px 3px var(--mvSpectacleColor);opacity:0;animation:mvSpectacleFly var(--d) ease-in-out var(--delay) infinite}
#mv88Reveal .mvSpectacleBurst{position:absolute;inset:10%;border:4px solid var(--mvSpectacleColor);border-radius:50%;box-shadow:0 0 42px var(--mvSpectacleColor);animation:mvSpectacleBurst .75s ease-out both;pointer-events:none}
/* One ring element: a double border and soft gradient give SSR its own reveal
   without adding more particles, extra timers, or another flash. */
#mv88Reveal .mvSpectacleBurst[data-tier="SSR"]{inset:8% 13%;border:6px double #ffe8a6;
 background:radial-gradient(ellipse,transparent 56%,#ffe39530 69%,transparent 76%);
 box-shadow:0 0 24px #f5bc5fa8,inset 0 0 16px #ffe0a180;
 animation:mvSpectacleCrown .9s cubic-bezier(.16,1,.3,1) both}
body:is(.mvGachaEco,.forceReduce) #mv88Reveal :is(.mvSpectacleParticles,.mvSpectacleBurst){display:none}
body:is(.mvGachaEco,.forceReduce) #mv88Reveal :is(.mv88Capsule,.mv88Card,.mv88Results),
body:is(.mvGachaEco,.forceReduce) #mv88Reveal .mv88Stage::before,
body:is(.mvGachaEco,.forceReduce) #mv88Reveal .mv88Stage::after,
body:is(.mvGachaEco,.forceReduce) #mv88Reveal .mv88Card::before{animation:none!important;transition:none!important}
#mv88Reveal .mv88Results{grid-template-columns:repeat(auto-fit,minmax(min(125px,38vw),1fr));align-content:start;gap:12px}
#mv88Reveal .mv88Card{position:relative;box-shadow:0 5px 25px #0008;animation:mvSpectacleCard .6s cubic-bezier(.16,1,.3,1) both;animation-delay:calc(var(--card-index,0) * 75ms)}
#mv88Reveal .mv88Card::before{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:linear-gradient(115deg,transparent 12%,#ffffff38 45%,transparent 60%);transform:translateX(-150%);animation:mvSpectacleShine 2.5s ease-in-out calc(var(--card-index,0) * 95ms) 1}
#mv88Reveal .mv88Card-SSR{border-color:#f9d574;box-shadow:0 0 20px #efbd57b0,0 9px 25px #0009}
#mv88Reveal .mv88Card-SR{border-color:#ce92fd;box-shadow:0 0 16px #a15ee588,0 9px 25px #0009}
#mv88Reveal .mv88Card strong{font-size:21px;text-shadow:0 0 10px currentColor}
#mv88Reveal .mv88Results:not([hidden]){animation:mvSpectacleResult .4s ease-out both}
#mv88Reveal.mv88-SSR:not([data-phase="1"]) .mv88Inner{filter:drop-shadow(0 0 22px #d2a94b55)}
@keyframes mvSpectacleOrbit{from{transform:rotateX(66deg) rotate(0)}to{transform:rotateX(66deg) rotate(360deg)}}
@keyframes mvSpectacleGlow{to{opacity:.95;filter:blur(32px)}}
@keyframes mvSpectacleCharge{from{transform:scale(.89) rotate(-14deg)}to{transform:scale(1.15) rotate(14deg)}}
@keyframes mvSpectacleAwaken{0%,100%{transform:scale(.9) rotate(-5deg)}50%{transform:scale(1.22) rotate(5deg)}}
@keyframes mvSpectacleFly{0%{opacity:0;transform:translate3d(0,25px,0) scale(.3)}22%{opacity:.85}100%{opacity:0;transform:translate3d(var(--dx),-115px,0) scale(1.1)}}
@keyframes mvSpectacleBurst{from{transform:scale(.15);opacity:1}to{transform:scale(1.7);opacity:0}}
@keyframes mvSpectacleCrown{from{transform:scale(.55) rotate(-15deg);opacity:.75}to{transform:scale(1.45) rotate(15deg);opacity:0}}
@keyframes mvSpectacleCard{from{opacity:0;transform:translateY(55px) rotateY(85deg) scale(.8)}to{opacity:1;transform:translateY(0) rotateY(0) scale(1)}}
@keyframes mvSpectacleShine{0%,30%{transform:translateX(-150%)}90%,100%{transform:translateX(150%)}}
@keyframes mvSpectacleResult{from{opacity:.45;transform:scale(.94)}to{opacity:1;transform:scale(1)}}
@media(max-width:390px){#mv88Reveal .mv88Results{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(prefers-reduced-motion:reduce){#mv88Reveal .mv88Stage:before,#mv88Reveal .mv88Stage:after,#mv88Reveal .mv88Capsule,#mv88Reveal .mvSpectacleParticle,#mv88Reveal .mvSpectacleBurst,#mv88Reveal .mv88Card,#mv88Reveal .mv88Card::before,#mv88Reveal .mv88Results{animation:none!important;transition:none!important}}
`;if(!document.getElementById(style.id))document.head.append(style);
const reduce=()=>document.body.classList.contains('mvGachaEco')||document.body.classList.contains('forceReduce')||
 !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const mounted=new WeakMap();
const resultTier = cards => cards.some(card=>card.classList.contains('mv88Card-SSR')) ? 'SSR' : '';

function decorate(overlay){
 const stage=overlay.querySelector('.mv88Stage'),results=overlay.querySelector('.mv88Results');
 const prior=mounted.get(overlay);
 if(prior&&prior.stage===stage&&prior.results===results)return;
 if(prior){prior.cleanup();mounted.delete(overlay);overlay.querySelectorAll('.mvSpectacleParticles,.mvSpectacleBurst').forEach(node=>node.remove());}
 delete overlay.dataset.spectacleReady;
 // The reveal can mount in stages; retry on the next DOM mutation until both nodes exist.
 if(!stage||!results)return;
 overlay.dataset.spectacleReady='true';
 if(!reduce()){
  const field=document.createElement('div');field.className='mvSpectacleParticles';field.setAttribute('aria-hidden','true');
  for(let i=0;i<24;i++){
   const p=document.createElement('i');p.className='mvSpectacleParticle';
   p.style.setProperty('--x',((i*37+11)%97)+'%');
   p.style.setProperty('--y',((i*23+29)%83)+'%');
   p.style.setProperty('--s',(2+i%4*2)+'px');
   p.style.setProperty('--dx',((i*19)%120-60)+'px');
   p.style.setProperty('--d',(1.8+(i%5)*.3)+'s');
   p.style.setProperty('--delay',(-i*.14)+'s');
   field.append(p);
  }
  stage.prepend(field);
 }
 let burstDone=false;
 let previousCards=[];
 let previousSignature='';
 const sync=()=>{
  const cards=[...results.querySelectorAll('.mv88Card')];
  cards.forEach((card,i)=>card.style.setProperty('--card-index',String(i)));
  // Reused card elements may receive new image/text content for the next draw.
  // Decoding artwork replaces previews and can change image URLs several times.
  // Only the result's tier and name identify a new award on a reused node.
  const signature=JSON.stringify(cards.map(card=>[
   card.querySelector(':scope > strong')?.textContent,
   card.querySelector(':scope > span:not(.mv88New)')?.textContent
  ]));
  // Some draw paths replace cards without hiding the results container first.
  // Treat an empty result set or a wholly replaced card set as a new reveal.
  if(results.hidden||cards.length===0|| (previousCards.length>0&&cards.length>0&&!cards.some(card=>previousCards.includes(card))) || (previousSignature&&signature!==previousSignature))burstDone=false;
  previousCards=cards;
  previousSignature=signature;
  // A hidden reveal can still receive card updates while preparing the next draw.
  // Never flash a closed overlay; let the visible reveal trigger its own burst.
  const overlayConcealed=overlay.hidden||overlay.getAttribute('aria-hidden')==='true'||!overlay.getClientRects().length||window.getComputedStyle(overlay).visibility==='hidden';
  const concealed=overlayConcealed||results.hidden||results.getAttribute('aria-hidden')==='true'||!results.getClientRects().length||window.getComputedStyle(results).visibility==='hidden';
  // A CSS-hidden overlay still runs infinite particle animations unless paused explicitly.
  // toggle() is idempotent; the class observer causes at most one additional sync.
  overlay.classList.toggle('mvSpectacleHidden',overlayConcealed);
  if(document.hidden||concealed){
   // Cancel the transient flash, but keep its consumed state on backgrounding.
   // Only a new result or a closed reveal should arm another burst.
   overlay.querySelectorAll('.mvSpectacleBurst').forEach(node=>node.remove());
   if(overlayConcealed||results.hidden||cards.length===0)burstDone=false;
   return;
  }
  // Do not fire before any cards have actually been rendered.
  if(!burstDone&&cards.length&&!reduce()){
   burstDone=true;
   const flash=document.createElement('div');flash.className='mvSpectacleBurst';
   const tier=resultTier(cards);
   if(tier)flash.dataset.tier=tier;
   flash.setAttribute('aria-hidden','true');overlay.append(flash);
   flash.addEventListener('animationend',()=>flash.remove(),{once:true});
   // Backgrounded WebViews may suppress animationend; never leave a stale flash.
   window.setTimeout(()=>flash.remove(),1500);
  }
 };
 const observer=new MutationObserver(sync);observer.observe(results,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden','src']});
 // The overlay can become visible without changing the results subtree.
 const visibilityObserver=new MutationObserver(sync);visibilityObserver.observe(overlay,{attributes:true,attributeFilter:['hidden','aria-hidden','class','style']});
 // CSS-driven visibility changes can occur without changing the hidden attribute.
 const resultsVisibilityObserver=new MutationObserver(sync);
 resultsVisibilityObserver.observe(results,{attributes:true,attributeFilter:['class','style','aria-hidden']});sync();
 const onVisibilityChange=()=>{overlay.classList.toggle('mvSpectacleSuspended',document.hidden);sync();};
 document.addEventListener('visibilitychange',onVisibilityChange);
 onVisibilityChange();
 const cleanup=()=>{document.removeEventListener('visibilitychange',onVisibilityChange);overlay.classList.remove('mvSpectacleSuspended','mvSpectacleHidden');observer.disconnect();visibilityObserver.disconnect();resultsVisibilityObserver.disconnect();removal.disconnect();mounted.delete(overlay);delete overlay.dataset.spectacleReady;overlay.querySelectorAll('.mvSpectacleParticles,.mvSpectacleBurst').forEach(node=>node.remove());window.removeEventListener('pagehide',cleanup);};
 const removal=new MutationObserver(()=>{if(!overlay.isConnected){cleanup();mounted.delete(overlay)}});// The overlay is nested inside the app root, not a direct body child.
 removal.observe(document.body,{childList:true,subtree:true});
 mounted.set(overlay,{stage,results,cleanup});
 window.addEventListener('pagehide',cleanup,{once:true});
}
function scan(){const overlay=document.getElementById('mv88Reveal');if(overlay)decorate(overlay)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
function start(){
 scan();
 // DOM updates during a reveal can arrive in large batches (including particles).
 // Coalesce them so a draw never repeatedly walks the full overlay in one tick.
 let pending=false;
 const scheduleScan=()=>{
  if(pending)return;
  pending=true;
  // Older embedded WebViews may not expose queueMicrotask. A resolved promise
  // still coalesces mutations without waiting for another animation frame.
  Promise.resolve().then(()=>{pending=false;scan()});
 };
 const observer=new MutationObserver(scheduleScan);
 const observe=()=>{if(document.body)observer.observe(document.body,{childList:true,subtree:true})};
 observe();
 // iOS may restore a suspended WebView from the back-forward cache without reloading scripts.
 // Reconnect observers and recreate effects after pagehide cleanup.
 window.addEventListener('pagehide',()=>observer.disconnect());
 window.addEventListener('pageshow',()=>{observe();scan()});
}
})();
