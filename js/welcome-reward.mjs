// Account-bound, server-only welcome reward. No local coin arithmetic or grants.
export const WELCOME_VERSION='welcome100-v1';
const states=new Set(['off','ineligible','ready','received','deferred','unavailable']);
const actions=new Set(['status','claim']);
function timeout(work,ms=8000){
 let timer;
 return Promise.race([work,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('welcome_timeout')),ms)})]).finally(()=>clearTimeout(timer));
}
export async function welcomeRpc(client,owner,action,isCurrent,ms=8000){
 if(!owner||!actions.has(action)||!isCurrent()||!client?.auth?.getSession||!client?.rpc)return null;
 try{
  const {data,error}=await timeout(client.auth.getSession(),ms);
  const session=data?.session;
  if(error||!session?.access_token||session.user?.id!==owner||session.user?.is_anonymous===true||!isCurrent())return null;
  const req=client.rpc('welcome_reward_v1',{p_action:action});
  // Bind the verified account token, not a later SDK session. Older SDKs
  // lacking the bound-header builder cannot make a welcome claim.
  if(typeof req?.setHeader!=='function'||!isCurrent())return null;
  const result=await timeout(req.setHeader('Authorization','Bearer '+session.access_token),ms);
  if(!isCurrent()||result?.error||result?.data?.version!==WELCOME_VERSION||
     result.data.amount!==100||result.data.owner!==owner||!states.has(result.data.state))return null;
  return result.data.state;
 }catch{return null;}
}
const copy={
 ja:['🎁 新規登録プレゼント','無料ムシコイン100枚をプレゼントしました！','無料ムシコイン100枚の受け取りを確認中です。','ただいま準備中です。時間をおいて再確認してください。','再確認'],
 en:['🎁 New player gift','100 free Mushi Coins received!','Confirming your 100 free Mushi Coins.','Please check again later.','Check again'],
 ko:['🎁 신규 등록 선물','무료 무시 코인 100개를 받았습니다!','무료 무시 코인 100개 확인 중입니다.','잠시 후 다시 확인해 주세요.','다시 확인'],
 'zh-Hans':['🎁 新用户礼物','已领取100枚免费虫币！','正在确认100枚免费虫币。','请稍后再次确认。','再次确认'],
 'zh-Hant':['🎁 新用戶禮物','已領取100枚免費蟲幣！','正在確認100枚免費蟲幣。','請稍後再次確認。','再次確認'],
 es:['🎁 Regalo de bienvenida','¡Has recibido 100 Mushi Coins gratis!','Confirmando tus 100 Mushi Coins gratis.','Vuelve a comprobar más tarde.','Comprobar'],
 fr:['🎁 Cadeau de bienvenue','100 Mushi Coins gratuits reçus !','Confirmation de tes 100 Mushi Coins gratuits.','Réessaie plus tard.','Vérifier'],
 de:['🎁 Willkommensgeschenk','100 kostenlose Mushi Coins erhalten!','100 kostenlose Mushi Coins werden bestätigt.','Bitte später erneut prüfen.','Erneut prüfen']
};
const claimLabels={ja:'100ムシコインを受け取る',en:'Claim 100 Mushi Coins',ko:'무시 코인 100개 받기','zh-Hans':'领取100枚虫币','zh-Hant':'領取100枚蟲幣',es:'Recibir 100 Mushi Coins',fr:'Recevoir 100 Mushi Coins',de:'100 Mushi Coins erhalten'};
export function mountWelcomeReward(win=window,doc=document){
 const owner=()=>win.user?.is_anonymous===true?null:(win.user?.id||null);
 let active=null,epoch=0,busy=false,state=null,queued=false,lastCheck=0,announced=false,lastNotice=null;
 const publishNotice=visible=>{
  const value={owner:active,visible:visible===true,ready:visible===true&&state==='ready'};
  const key=JSON.stringify(value);if(lastNotice===key)return;lastNotice=key;
  // Ephemeral, account-bound notice status, never a coin grant.
  doc.dispatchEvent(new CustomEvent('mushiverse:welcome-notice-state',{detail:value}));
 };
 const hide=()=>{doc.getElementById('mvWelcomeGift')?.remove();publishNotice(false)};
 const invalidate=(next,force=false)=>{
  if(!force&&next===active)return;
  active=next;epoch++;busy=false;state=null;lastCheck=0;announced=false;hide();
 };
 const render=()=>{
  if(active!==owner()||!['ready','received','confirming','deferred'].includes(state)){hide();return;}
  const host=doc.getElementById('mvHomeAnnouncements');if(!host)return;
  const lang=typeof win.globalPreferredLanguage==='function'?win.globalPreferredLanguage():'ja';
  const words=copy[lang]||copy.en;
  let panel=doc.getElementById('mvWelcomeGift');
  if(!panel){panel=doc.createElement('section');panel.id='mvWelcomeGift';panel.setAttribute('aria-labelledby','mvWelcomeGiftTitle');
   const h=doc.createElement('h3');h.id='mvWelcomeGiftTitle';
   const message=doc.createElement('p');message.setAttribute('role','status');message.id='mvWelcomeGiftMessage';
   const retry=doc.createElement('button');retry.type='button';retry.id='mvWelcomeGiftRetry';retry.className='btn';retry.addEventListener('click',()=>{if(active&&owner()===active&&!host.hidden&&!doc.hidden&&!busy)void check(true,true)});
   panel.append(h,message,retry);
   host.append(panel);
  }
  panel.querySelector('h3').textContent=words[0];
  panel.querySelector('p').textContent=state==='ready'?'':state==='received'?words[1]:state==='deferred'?words[3]:words[2];
  const retry=panel.querySelector('button');retry.textContent=state==='ready'?(claimLabels[lang]||claimLabels.en):words[4];retry.hidden=state==='received';retry.disabled=busy;
  publishNotice(true);
 };
 const sync=()=>{
  const next=owner();
  if(next!==active)invalidate(next);
 };
 const check=async(force=false,claim=false)=>{
  sync();
  if(!active||busy||doc.hidden||doc.body?.dataset.screen!=='profile')return;
  // Received/ineligible is terminal for this account and this app session.
  if(state==='received'||state==='ineligible'){render();return;}
  const now=Date.now();
  if(!claim&&lastCheck&&now-lastCheck<(force?5000:60000)){render();return;}
  lastCheck=now;
  const id=active,token=epoch;busy=true;render();
  const current=()=>active===id&&epoch===token&&owner()===id;
  try{
   let result=await welcomeRpc(win.db,id,'status',current);
   if(!current())return;
   if(result==='ready'&&claim){
    state='confirming';render();
    result=await welcomeRpc(win.db,id,'claim',current);
   }
   if(!current())return;
   if(result==='received'){
    state='received';
    if(!announced){
     announced=true;
     // Ask existing authoritative wallet reader to refetch, not locally credit.
     doc.dispatchEvent(new Event('mushiverse:welcome-reward-credited'));
    }
   }else if(result){state=result;}
   // If unavailable before any accepted ready state, stay silent. After a
   // possibly committed claim, keep confirming so retries recover the receipt.
  }finally{if(current()){busy=false;render();}}
 };
 function schedule(force=false){
  sync();render();
  if(queued)return;queued=true;
  setTimeout(()=>{queued=false;void check(force);},0);
 }
 doc.addEventListener('mushiverse:profile-account',()=>schedule());
 doc.addEventListener('mushiverse:home-opened',()=>schedule());
 doc.addEventListener('mushiverse:home-announcements-open',()=>schedule(true));
 doc.addEventListener('mushiverse:onboarding-home-ready',event=>{if(event.detail?.owner===owner())schedule(true)});
 doc.addEventListener('mushiverse:language-changed',render);
 doc.addEventListener('visibilitychange',()=>{if(!doc.hidden)schedule();});
 win.addEventListener('online',()=>schedule());
 win.addEventListener('pageshow',()=>schedule());
 win.db?.auth?.onAuthStateChange?.((event,session)=>{
  const next=event==='SIGNED_OUT'||session?.user?.is_anonymous===true?null:session?.user?.id??null;
  if(event==='SIGNED_OUT'||(active&&next!==active))invalidate(null,true);
  // SDK auth callbacks must release their lock before getSession().
  setTimeout(()=>schedule(),0);
 });
 schedule();
}
if(typeof window!=='undefined'&&typeof document!=='undefined'){
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>mountWelcomeReward(),{once:true});
 else mountWelcomeReward();
}
