// Public-path strength label renderer for legacy card UIs. Opt-in; no database writes.
(function(global){
'use strict';
const strength = card => {
 const key=String(card.id??card.number??card.name??'unknown');let h=2166136261;
 for(const ch of key) h=Math.imul(h^ch.charCodeAt(0),16777619)>>>0;
 const r=String(card.rarity||'N').toUpperCase(),tier=({N:0,R:6,SR:12,SSR:24,LR:34})[r]??0;
 const val=(name,base,shift,range)=>Number.isFinite(Number(card[name]))&&Number(card[name])>=0?Number(card[name]):base+tier+(h>>>shift)%range;
 const hp=val('maxHp',130,0,23),atk=val('attack',30,5,13),def=val('defense',25,10,13),spd=val('speed',25,15,13);
 return Math.round(hp*.2+atk*2+def*1.5+spd*1.25);
};
function badge(card){const el=document.createElement('span');el.className='mv-card-strength-badge';el.textContent='つよさ '+strength(card);el.setAttribute('aria-label',el.textContent);return el;}
function attach(element,card){if(!element||!card)return false;let el=element.querySelector('.mv-card-strength-badge');if(!el){el=badge(card);element.appendChild(el);}else el.textContent='つよさ '+strength(card);return true;}
global.MushiverseCardStrength=Object.freeze({strength,badge,attach});
})(window);
