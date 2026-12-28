import {verifyDedicatedReviewPassword} from './review-auth-core.mjs';
import {email,expectedUid,publicKey} from './review-auth-runtime.mjs';
const pw=document.getElementById('review-password'),button=document.getElementById('review-check'),status=document.getElementById('review-result');
const clear=()=>{pw.value=''};
window.addEventListener('pagehide',clear);window.addEventListener('beforeunload',clear);
button.addEventListener('click',async()=>{
 if(button.disabled)return;button.disabled=true;
 let password=pw.value;clear();
 status.textContent='確認中…';
 try{
  const result=await verifyDedicatedReviewPassword({email,password,expectedUid,publicKey});
  status.textContent=result.ok?'専用認証を確認しました。接続確認用のセッションは終了しました。':'認証確認が完了しませんでした。操作を止めてください。';
 }catch{status.textContent='認証確認が完了しませんでした。'}
 finally{password=null;clear();button.disabled=false;}
});
