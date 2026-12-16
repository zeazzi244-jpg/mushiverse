(()=>{'use strict';
function init(){
 const home=document.getElementById('profile');if(!home)return;
 const panel=document.createElement('section');panel.id='mvHomeRecentCards';panel.setAttribute('aria-label','最近取得したカード');
 panel.innerHTML='<h2>🎴 最近取得したカード</h2><div class="mvHomeRecentItems" aria-live="polite"></div><button type="button" class="mvHomeAllCards">すべてのカードを見る</button>';
 const style=document.createElement('style');style.textContent='#mvHomeRecentCards{display:block!important;margin:14px 0;padding:14px;border-radius:16px;background:#142b20;color:#f6f1dd;border:1px solid #456b50}#mvHomeRecentCards h2{font-size:17px;margin:0 0 10px}#mvHomeRecentCards .mvHomeRecentItems{display:flex;gap:8px;flex-wrap:wrap}#mvHomeRecentCards .mvHomeRecentItems span{border:1px solid #53765a;background:#244631;border-radius:9px;padding:8px;font-size:12px}#mvHomeRecentCards button{margin-top:10px;padding:9px 12px;border-radius:9px;background:#d7c28a;color:#1b3024;border:0;font-weight:700}';document.head.append(style);
 const intro=home.querySelector('.mvSectionIntro');intro?.insertAdjacentElement('afterend',panel);
 panel.querySelector('button').addEventListener('click',()=>document.querySelector('nav [data-tab="collection"]')?.click());
 function render(){
  const mount=panel.querySelector('.mvHomeRecentItems');let cards=[];
  try{const key='mushiverse-v77-game:'+(window.user?.id?'user:'+window.user.id:'guest');const data=JSON.parse(localStorage.getItem(key)||'{}');cards=Array.isArray(data.cards)?data.cards:[]}catch{}
  const unique=new Set();const recent=[];
  for(let i=cards.length-1;i>=0&&recent.length<4;i--){const c=cards[i];if(typeof c?.name!=='string'||unique.has(c.name))continue;unique.add(c.name);recent.push(c)}
  mount.replaceChildren();
  if(!recent.length){const empty=document.createElement('p');empty.textContent='まだカードがありません。ガチャで最初の1枚を手に入れよう！';mount.append(empty);return}
  for(const card of recent){const item=document.createElement('span');item.textContent=(card.rarity||'N')+' · '+card.name;mount.append(item)}
 }
 document.addEventListener('mushiverse:gacha-drawn',render);document.addEventListener('mushiverse:profile-account',render);window.addEventListener('pageshow',render);render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
