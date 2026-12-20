import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,verify} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {fetchSales,makeToken,reportURL} from './fetch-apple-sales-reports.mjs';
import {sales} from '../integrations/mushiverse-connect/sources.mjs';
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const credentials={keyId:'ABCDEFGHIJ',issuer:'12345678-1234-1234-1234-123456789abc',key:privateKey.export({format:'pem',type:'pkcs8'})};
const base={vendor:'12345678',parent:'test-app',credentials,dates:{day:'2026-12-03'}};
const header='SKU\tParent Identifier\tUnits\tDeveloper Proceeds\tCustomer Price\tCountry Code\tCurrency of Proceeds\tCustomer Currency\tBegin Date\tEnd Date\n';
const line=(units,price,proceeds,country='JP',currency='JPY',begin='12/03/2026',end=begin,parent='test-app')=>['mushiverse.coins.100',parent,units,proceeds,price,country,currency,currency,begin,end].join('\t')+'\n';
const zip=rows=>new Response(gzipSync(header+rows));
test('signs ES256 Apple JWT with a five-minute lifetime',()=>{
 const token=makeToken(credentials,100);const [a,b,c]=token.split('.');
 assert.equal(JSON.parse(Buffer.from(b,'base64url')).exp,400);
 assert(verify('sha256',Buffer.from(a+'.'+b),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(c,'base64url')));
});
test('requests only fixed HTTPS read endpoint with approved filters',()=>{
 const u=reportURL('day','12345678','2026-12-03');
 assert.equal(u.origin,'https://api.appstoreconnect.apple.com');assert.equal(u.pathname,'/v1/salesReports');assert.equal(u.searchParams.get('filter[reportType]'),'SALES');
 assert.throws(()=>reportURL('day','12345678','2026-02-30'));assert.throws(()=>reportURL('wrong','12345678','2026-12-03'));
});
test('net refund calculation, app filter and separate currencies',async()=>{
 const data=await fetchSales(base,async(u,req)=>{
  assert.equal(req.method,'GET');assert.equal(req.redirect,'error');assert(req.headers.authorization.startsWith('Bearer '));
  return zip(line(2,160,112)+line(-1,-160,112)+line(1,1,0.7,'US','USD')+line(3,160,112,'JP','JPY','12/03/2026','12/03/2026','other-app'));
 });
 assert.deepEqual(data.day.customer_net_by_currency,{JPY:'160',USD:'1'});
 assert.deepEqual(data.day.proceeds_net_by_currency,{JPY:'112',USD:'0.7'});
 assert.equal(data.month,null);
});
test('404 and unrelated rows are unavailable, never zero',async()=>{
 assert.equal((await fetchSales(base,async()=>new Response('',{status:404}))).day,null);
 assert.equal((await fetchSales(base,async()=>zip(line(1,160,112,'JP','JPY','12/03/2026','12/03/2026','other-app')))).day,null);
});
test('rejects unauthorized, invalid gzip, and wrong report period',async()=>{
 await assert.rejects(fetchSales(base,async()=>new Response('private error',{status:403})),/HTTP 403/);
 await assert.rejects(fetchSales(base,async()=>new Response('not-gzip')),/Expected gzip/);
 await assert.rejects(fetchSales(base,async()=>zip(line(1,160,112,'JP','JPY','12/02/2026'))),/period mismatch/);
});
test('checks full weekly and monthly period, no overlapping sums',async()=>{
 const d=await fetchSales({...base,dates:{week:'2026-12-03',month:'2026-11-01'}},async u=>u.searchParams.get('filter[frequency]')==='WEEKLY'?zip(line(1,160,112,'JP','JPY','11/30/2026','12/06/2026')):zip(line(1,160,112,'JP','JPY','11/01/2026','11/30/2026')));
 assert.deepEqual(d.week.period,['2026-11-30','2026-12-06']);
 assert.deepEqual(d.month.period,['2026-11-01','2026-11-30']);assert.equal(d.day,null);
});

test('output is accepted by existing Connect source with currency-specific totals',async()=>{const data=await fetchSales(base,async()=>zip(line(1,160,112)));const result=sales(JSON.stringify(data));assert.deepEqual(result.day.customer,{JPY:'160'});assert.deepEqual(result.day.proceeds,{JPY:'112'});assert.equal(result.week,null);assert.equal(result.month,null);});
