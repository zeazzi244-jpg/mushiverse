// Trusted settled metadata only; no RNG, wallet, network, or awards.
const isAlba=card=>card.cardId==='lr_albaseraph'||['アルバセラフ','創世の白蝶・アルバセラフ'].includes(card.name);
export function resolveRevealDurationMs(card={}){
 const tier=String(card.rarity||'').toUpperCase();
 if(tier==='LR')return card.isNew===false?1200:isAlba(card)?4200:2600;
 const high=['SR','SSR','UR'].includes(tier);
 return card.isNew===true?(high?1800:1100):(high?800:450);
}
export function revealTimeline(card={}){
 const duration=resolveRevealDurationMs(card),legend=card.rarity==='LR',alba=legend&&isAlba(card);
 const high=legend||['SSR','UR'].includes(card.rarity);
 // Each boundary is within the currently tapped capsule only.
 const disclose=legend&&card.isNew===false?500:alba?1500:legend?1000:Math.round(duration*.40);
 const freeze=legend?350:0;
 const fingerprint=String(card.cardId??card.name??'').split('').reduce((n,ch)=>(n+ch.charCodeAt(0))%17,0);
 const reversal=legend||(high&&fingerprint%5===0); // presentation only; never a draw flag
 return Object.freeze({duration,disclose,freeze,freezeAt:disclose-freeze,high,legend,alba,reversal});
}
if(typeof window!=='undefined')window.mushiverseGachaTimeline=revealTimeline;
