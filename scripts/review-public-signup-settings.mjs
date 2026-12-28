// Public auth settings only, no signup/email/start session request.
import {readFileSync} from 'node:fs';
import {getShippedPublicKey,ORIGIN} from './pilot-review-auth-preflight.mjs';
const key=getShippedPublicKey(readFileSync('index.html','utf8'));
try{
 const r=await fetch(ORIGIN+'/auth/v1/settings',{method:'GET',headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{})},redirect:'error',signal:AbortSignal.timeout(10000)});
 if(r.status!==200)throw Error('settings unavailable');
 const d=await r.json();
 console.log(JSON.stringify({emailAuthEnabled:d.external?.email===true,signupDisabled:typeof d.disable_signup==='boolean'?d.disable_signup:null,emailAutoconfirm:typeof d.mailer_autoconfirm==='boolean'?d.mailer_autoconfirm:null,confirmationRequired:typeof d.mailer_autoconfirm==='boolean'?!d.mailer_autoconfirm:null,smtpDeliveryVerified:false}));
}catch{console.error('PUBLIC_AUTH_SETTINGS_UNAVAILABLE');process.exitCode=1}
