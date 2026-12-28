// Local offline fixture for the real account form and wallet status.
(() => {
 const NEW='11111111-1111-4111-8111-111111111111',OLD='22222222-2222-4222-8222-222222222222',SKIP='33333333-3333-4333-8333-333333333333';
 const emails={'new@example.test':NEW,'old@example.test':OLD,'skip@example.test':SKIP};
 const created=()=>new Date().toISOString();
 const initial={ [OLD]:{id:OLD,created_at:'2026-01-01T00:00:00Z',identities:[{id:OLD}],email:'old@example.test',is_anonymous:false}};
 const accounts=()=>({...initial,...JSON.parse(sessionStorage.getItem('qa-first-accounts')||'{}')});
 const current=()=>accounts()[sessionStorage.getItem('qa-first-session')]||null;
 const session=()=>current()?{user:current(),access_token:'fixture-local-only'}:null;
 const listeners=new Set(),events=[],actions=[];
 const qa={NEW,OLD,SKIP,events,actions,blockWallet:false,blockPartner:false,blockInvite:false,blockRestore:sessionStorage.getItem('qa-first-delay')==='yes',releaseRestore:[]};
 window.qaFirst=qa;
 document.addEventListener('mushiverse:first-tutorial-complete',e=>events.push(e.detail));
 const emit=(event)=>{for(const cb of [...listeners])cb(event,session());};
 function query(){
  const q={};
  for(const method of ['select','eq','order','limit','range','in','is','ilike','filter','gte','lte','neq','or','match','not'])q[method]=()=>q;
  q.single=q.maybeSingle=async()=>({data:null,error:null});
  q.then=(yes,no)=>Promise.resolve({data:[],error:null}).then(yes,no);
  return q;
 }
 const auth={
  onAuthStateChange(cb){listeners.add(cb);return{data:{subscription:{unsubscribe:()=>listeners.delete(cb)}}};},
  async getSession(){if(qa.blockRestore){await new Promise(resolve=>qa.releaseRestore.push(resolve));}return{data:{session:session()},error:null};},
  async getUser(){return{data:{user:current()},error:null};},
  async signUp({email}){
   const id=emails[email];if(!id)return{error:{message:'unknown fixture email'}};
   if(accounts()[id])return{data:{user:{...accounts()[id],identities:[]},session:null},error:null};
   const user={id,created_at:created(),identities:[{id}],email,is_anonymous:false};
   sessionStorage.setItem('qa-first-accounts',JSON.stringify({...accounts(),[id]:user}));
   return{data:{user,session:null},error:null};
  },
  async signInWithPassword({email}){
   const id=emails[email];if(!accounts()[id])return{error:{message:'not registered'}};
   sessionStorage.setItem('qa-first-session',id);emit('SIGNED_IN');return{data:{session:session(),user:current()},error:null};
  },
  async signOut(){sessionStorage.removeItem('qa-first-session');emit('SIGNED_OUT');return{error:null};}
 };
 qa.allowRestore=()=>{qa.blockRestore=false;sessionStorage.removeItem('qa-first-delay');qa.releaseRestore.splice(0).forEach(resolve=>resolve());};
 const receiptKey=id=>'qa-server-partner:'+id;
 qa.partner=id=>JSON.parse(sessionStorage.getItem(receiptKey(id))||'null');
 qa.grants=id=>Number(sessionStorage.getItem('qa-server-partner-grants:'+id)||0);
 qa.seedInvite=id=>sessionStorage.setItem(receiptKey(id),JSON.stringify({cardId:'mv-classic-002',rarity:'N',stage:'invite'}));
 const proofKey=id=>'qa-server-proof:'+id;
 qa.proof=id=>JSON.parse(sessionStorage.getItem(proofKey(id))||'null');
 const db={auth,from:query,rpc:async(name,args={})=>{
  const {action}=args,id=current()?.id;
  if(name==='first_partner_proof_begin_v1'||name==='first_partner_proof_step_v1'){
   actions.push([name,args.p_turn??'begin',id]);
   if(qa.blockPartner||!id||qa.partner(id)?.stage!=='battle')return {data:null,error:{message:'unavailable'}};
   if(name==='first_partner_proof_begin_v1'){
    const row={attempt:crypto.randomUUID(),turns:0,finalHand:qa.partner(id).cardId==='mv-classic-001'?'paper':'rock'};
    sessionStorage.setItem(proofKey(id),JSON.stringify(row));return {data:{attempt:row.attempt,finalHand:row.finalHand},error:null};
   }
   const row=qa.proof(id),turn=args.p_turn;
   if(!row||args.p_attempt!==row.attempt||!Number.isInteger(turn)||turn<1||turn>4||turn>row.turns+1||args.p_hand!==['rock','scissors','paper',row.finalHand][turn-1]||args.p_special!==(turn===4))return {data:null,error:null};
   row.turns=Math.max(row.turns,turn);sessionStorage.setItem(proofKey(id),JSON.stringify(row));
   return {data:{accepted:true,attempt:row.attempt,turn},error:null};
  }
  if(name!=='first_partner_v1')return {data:null,error:null};
  actions.push([name,action,id]);
  if(qa.blockPartner)return {error:{message:'offline'}};
  if(!id||id===OLD)return {data:null,error:null};
  let row=qa.partner(id);
  if(!row&&action==='resume'){
   row={cardId:'mv-classic-001',rarity:'N',stage:'battle'};
   sessionStorage.setItem('qa-server-partner-grants:'+id,String(qa.grants(id)+1));
  }
  if(!row)return {error:{message:'missing receipt'}};
  if(action==='finish_battle'&&row.stage==='battle'&&qa.proof(id)?.turns===4)row={...row,stage:'invite'};
  if(action==='finish_invite'&&row.stage==='invite'){
   if(qa.blockInvite)return {error:{message:'offline'}};
   row={...row,stage:'home'};
  }
  sessionStorage.setItem(receiptKey(id),JSON.stringify(row));return {data:row,error:null};
 },functions:{async invoke(service,{body}){
  actions.push([service,body?.action,current()?.id??null]);
  if(service==='referral-rewards'){
   if(body.action==='status')return {data:{ok:true,eligible:current()?.id!==OLD,claimed:false},error:null};
   throw Error('No economic reward is simulated by this browser fixture.');
  }
  if(service!=='paid-gacha-wallet')return{data:{ok:true},error:null};
  if(body.action==='legendary_status')return{data:{ok:true,legendary:{cap:3,issued:0,remaining:3,enabled:false}}};
  if(body.action==='unified_status'){
   if(qa.blockWallet)return{error:'fixture offline'};
   const old=current()?.id===OLD;
   return{data:{ok:true,balance:old?88:0,free_balance:old?88:0,paid_balance:0,draws_enabled:true,paid_draws_enabled:false,has_more:false,draws:[],starter:null}};
  }
  throw Error('No award/draw/payment calls are allowed in this fixture.');
 }}};
 window.supabase={createClient:()=>db};
})();
