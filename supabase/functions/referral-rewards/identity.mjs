// Server-only helper; never ship the referral HMAC secret to a client.
export function verifiedEmailIdentity(raw) {
 if(typeof raw!=='string')return null;
 const email=raw.trim().toLowerCase();
 const parts=email.split('@');
 if(parts.length!==2||parts.some(part=>!part)||email.length>254||/\s/.test(email))return null;
 let [local,domain]=parts;
 // Google consumer mail recognizes dots, plus tags, and googlemail aliases.
 // Other providers may treat these as separate addresses; never guess.
 if(domain==='gmail.com'||domain==='googlemail.com'){
   domain='gmail.com';local=local.split('+',1)[0].replaceAll('.','');
 }
 return local?local+'@'+domain:null;
}
export async function referralSubject(raw,keyHex) {
 const email=verifiedEmailIdentity(raw);
 if(!email||typeof keyHex!=='string'||!/^[0-9a-f]{64}$/i.test(keyHex))return null;
 const keyBytes=Uint8Array.from(keyHex.match(/../g),s=>Number.parseInt(s,16));
 const key=await crypto.subtle.importKey('raw',keyBytes,{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const hash=await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(email));
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
