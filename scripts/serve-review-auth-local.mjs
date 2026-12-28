// LOOPBACK-ONLY. No deployment, no write to disk, no logging of requests or config.
// Usage on the SAME computer as the browser: REVIEW_UID=<id> REVIEW_EMAIL=<dedicated> node scripts/serve-review-auth-local.mjs
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
// Self-contained, only the shipped PUBLIC key. Do not import any Apple/admin code.
function getShippedPublicKey(html){
 const url=html.match(/const SUPABASE_URL\s*=\s*['"]([^'"]+)['"]/)?.[1];
 const key=html.match(/const KEY\s*=\s*['"]([^'"]+)['"]/)?.[1];
 if(url!=='https://jhowxtdemlsmetcwhekr.supabase.co'||typeof key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Shipped public key or project mismatch');
 return key;
}
const email=process.env.REVIEW_EMAIL,uid=process.env.REVIEW_UID;
if(!/^mushiverse-review-18241-[a-z0-9-]+@example\.com$/.test(email??'')||!(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/).test(uid??''))throw Error('Invalid dedicated identity');
const publicKey=getShippedPublicKey(readFileSync('index.html','utf8'));
const routes=new Map([
 ['/',{type:'text/html; charset=utf-8',content:readFileSync('review-tools/auth-local/index.html','utf8')}],
 ['/review-auth-core.mjs',{type:'application/javascript; charset=utf-8',content:readFileSync('review-tools/auth-local/review-auth-core.mjs','utf8')}],
 ['/review-auth-page.mjs',{type:'application/javascript; charset=utf-8',content:readFileSync('review-tools/auth-local/review-auth-page.mjs','utf8')}],
 ['/review-auth-runtime.mjs',{type:'application/javascript; charset=utf-8',content:'export const email='+JSON.stringify(email)+',expectedUid='+JSON.stringify(uid)+',publicKey='+JSON.stringify(publicKey)+';'}]
]);
const server=createServer((req,res)=>{
 // No request bodies. No POST, query strings, redirects, proxying or remote binding.
 if(req.method!=='GET'||!routes.has(req.url)||!/^127\.0\.0\.1:\d+$/.test(req.headers.host??'')){res.writeHead(404);res.end();return}
 const row=routes.get(req.url);
 res.writeHead(200,{'Content-Type':row.type,'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src https://jhowxtdemlsmetcwhekr.supabase.co; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY'});
 res.end(row.content);
});
server.listen(0,'127.0.0.1',()=>console.log('Local auth check ready: http://127.0.0.1:'+server.address().port+'/'));
setTimeout(()=>server.close(),10*60*1000).unref();
