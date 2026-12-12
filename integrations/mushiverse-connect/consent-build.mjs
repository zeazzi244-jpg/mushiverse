import {mkdirSync,writeFileSync,copyFileSync} from 'node:fs';
import {base,scope} from './http.mjs';
const issuer=process.env.RENDER_EXTERNAL_URL;
const key=process.env.MV_PUBLISHABLE_KEY;
if(!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(issuer)||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Site configuration missing');
mkdirSync('public/.well-known',{recursive:true});
copyFileSync('consent.html','public/index.html');
copyFileSync('consent.js','public/consent.js');
writeFileSync('public/config.js','export const config='+JSON.stringify({issuer,key,base,scope})+';');
writeFileSync('public/.well-known/oauth-authorization-server',JSON.stringify({
  issuer,authorization_endpoint:issuer+'/',token_endpoint:base+'/token',
  response_types_supported:['code'],grant_types_supported:['authorization_code'],
  token_endpoint_auth_methods_supported:['none'],scopes_supported:[scope],
  code_challenge_methods_supported:['S256'],authorization_response_iss_parameter_supported:true,
  client_id_metadata_document_supported:true
}));
