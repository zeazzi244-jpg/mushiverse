/* Mechanical confirmation role: strictly decorative, constructed only for an
   awarded SSR/LR after settlement. No rarity selection, wallet or draw API. */
(()=>{
 'use strict';
 if(window.mushiverseCreateConfirmMechanism)return;
 function make(cls,mark){
  const el=document.createElement('span');el.className=cls;
  if(mark)el.textContent=mark;return el;
 }
 function create(tier){
  if(!['SSR','LR'].includes(tier))return null;
  const root=document.createElement('div');
  root.className='mvGachaConfirmMechanism';root.dataset.confirmTier=tier;
  root.setAttribute('aria-hidden','true');root.hidden=true;
  const shell=make('mvConfirmShell'),left=make('mvConfirmWing mvConfirmWingLeft'),
   right=make('mvConfirmWing mvConfirmWingRight'),core=make('mvConfirmCore'),
   badge=make('mvConfirmRank',tier);
  core.append(badge);root.append(shell,left,right,core);
  return root;
 }
 function open(root){
  if(!root||!root.isConnected||root.dataset.confirmActive==='true'||
    document.hidden||document.body.classList.contains('forceReduce')||
    document.body.classList.contains('mvGachaEco')||
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)return false;
  root.dataset.confirmActive='true';root.hidden=false;return true;
 }
 window.mushiverseCreateConfirmMechanism=create;
 window.mushiverseOpenConfirmMechanism=open;
})();
