(()=>{'use strict';
function init(){
 const home=document.getElementById('profile');if(!home||document.getElementById('mvHomeRecentCards'))return;
 const panel=document.createElement('section');panel.id='mvHomeRecentCards';
 panel.innerHTML='<h2></h2><div class="mvHomeRecentItems" aria-live="polite"></div><button type="button" class="mvHomeAllCards"></button>';
 const style=document.createElement('style');
 style.textContent='#profile>#mvHomeRecentCards{margin:10px 0;padding:12px;border-radius:14px;background:#142b20;color:#f6f1dd;border:1px solid #456b50}#mvHomeRecentCards h2{font-size:16px;margin:0 0 6px}#mvHomeRecentCards .mvHomeRecentItems{display:flex;gap:6px;flex-wrap:wrap}#mvHomeRecentCards .mvHomeRecentItems span{border:1px solid #53765a;background:#244631;border-radius:9px;padding:6px;font-size:12px;overflow-wrap:anywhere}#mvHomeRecentCards button{margin-top:8px;min-height:44px;padding:8px 12px;border-radius:9px;background:#d7c28a;color:#1b3024;border:0;font-weight:700}';
 document.head.append(style);
 const intro=home.querySelector('.mvSectionIntro');if(!intro)return;intro.insertAdjacentElement('afterend',panel);
 panel.querySelector('button').addEventListener('click',()=>document.querySelector('nav [data-tab="collection"]')?.click());
 function render(){
  const {text,lang}=window.mushiverseCollectionLanguage.forLocale(globalPreferredLanguage());panel.lang=lang;
  panel.setAttribute('aria-label',text('recentCards'));panel.querySelector('h2').textContent='🎴 '+text('recentCards');panel.querySelector('button').textContent=text('viewAll');
  const mount=panel.querySelector('.mvHomeRecentItems');mount.replaceChildren();
  // Never fall back to guest ownership before the startup session is resolved.
  if((typeof authRestorePending!=='undefined'&&authRestorePending)||(window.db&&typeof window.user==='undefined'))return;
  let cards=[];
  try{const id=window.user?.id;const data=JSON.parse(localStorage.getItem('mushiverse-v77-game:'+(id?'user:'+id:'guest'))||'{}');const local=Array.isArray(data.cards)?data.cards:[];cards=window.mushiverseDisplayGachaCards?.(local)??local;}catch{}
  const unique=new Set();const recent=[];
  for(let i=cards.length-1;i>=0&&recent.length<4;i--){const c=cards[i];if(typeof c?.name!=='string'||!c.name||unique.has(c.name))continue;unique.add(c.name);recent.push(c)}
  if(!recent.length){const empty=document.createElement('p');empty.textContent=text('recentEmpty');mount.append(empty);return}
  for(const card of recent){const item=document.createElement('span');item.textContent=(card.rarity||'N')+' · '+card.name;mount.append(item)}
 }
 for(const event of ['mushiverse:gacha-drawn','mushiverse:profile-account','mushiverse:language-changed'])document.addEventListener(event,render);
 for(const event of ['pageshow','focus','mushiverse:duel-inventory'])window.addEventListener(event,render);
 window.addEventListener('storage',e=>{if(e.key===null||e.key.startsWith('mushiverse-v77-game:'))render()});
 render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
