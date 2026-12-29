// Read-only pagination of authenticated server history. A failed,
// stale, malformed, or truncated lookup never means no ownership.
export async function scanAlbaHistory({current,readPage,hasProof}){
  try{
    for(let page=0;page<=100;page++){
      if(!await current())return 'unknown';
      const reply=await readPage(page);
      if(!await current())return 'unknown';
      if(reply?.ok!==true||reply.page!==page||!Array.isArray(reply.draws)||
         reply.draws.length>50||typeof reply.has_more!=='boolean'||
         (reply.has_more&&reply.draws.length!==50))return 'unknown';
      if(hasProof(reply.draws)===true)return 'owned';
      if(!reply.has_more)return 'not-owned';
    }
  }catch{/* Network/auth failures are unknown, not missing ownership. */}
  return 'unknown';
}
