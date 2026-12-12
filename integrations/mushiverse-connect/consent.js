import {config} from './config.js';
const {issuer,key,base,scope}=config;
const origin=new URL(base).origin;
const p=new URLSearchParams(location.search);
const callback='https://chatgpt.com/connector_platform_oauth_redirect';
const form=document.querySelector('form'),status=document.getElementById('status');
const invalid=window.top!==window.self||location.origin!==issuer||
  [...p.keys()].some(k=>p.getAll(k).length!==1)||
  p.get('client_id')!=='https://chatgpt.com/oauth/client.json'||p.get('redirect_uri')!==callback||
  p.get('response_type')!=='code'||p.get('scope')!==scope||p.get('resource')!==base+'/mcp'||
  p.get('code_challenge_method')!=='S256'||!/^[A-Za-z0-9_-]{43}$/.test(p.get('code_challenge')||'')||
  !p.get('state')||p.get('state').length>2048;
history.replaceState(null,'','/');
status.textContent=invalid?'ChatGPTの接続設定から開始してください。':'認証先はムシバースのSupabaseです。';
async function post(path,data,token){
  const r=await fetch(origin+path,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
    headers:{apikey:key,'content-type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
    body:JSON.stringify(data),signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('authentication failed');
  return r.json();
}
if(!invalid){
  form.hidden=false;
  form.onsubmit=async e=>{
    e.preventDefault();
    const b=form.querySelector('button');
    if(b.disabled)return;
    b.disabled=true;
    status.textContent='認証中…';
    try{
      const payload={email:form.querySelector('#email').value.trim(),password:form.querySelector('#password').value};
      const otp=form.querySelector('#mfa').value;
      form.reset();
      const session=await post('/auth/v1/token?grant_type=password',payload);
      const factor=session.user.factors?.find(f=>f.factor_type==='totp'&&f.status==='verified');
      if(!factor||!session.access_token)throw Error('MFA required');
      const url='/auth/v1/factors/'+encodeURIComponent(factor.id);
      const challenge=await post(url+'/challenge',{},session.access_token);
      const verified=await post(url+'/verify',{challenge_id:challenge.id,code:otp},session.access_token);
      if(!verified.access_token)throw Error('MFA required');
      const code=await post('/rest/v1/rpc/mv_connect_approve',{p_challenge:p.get('code_challenge')},verified.access_token);
      if(!/^[a-f0-9]{64}$/.test(code))throw Error('denied');
      const target=new URL(callback);
      target.search=new URLSearchParams({code,state:p.get('state'),iss:issuer});
      location.replace(target.href);
    }catch{
      status.textContent='認証できませんでした。運営者アカウントと最新の認証コードをご確認ください。';
      b.disabled=false;
    }
  };
}
