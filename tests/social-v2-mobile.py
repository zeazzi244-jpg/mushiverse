"""Real built iPhone-sized app. All network blocked except local static files; mock server data, no user assets."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from os import environ
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

FIXTURE="""()=>{
 qaGacha.setup();
 const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222', peer='33333333-3333-4333-8333-333333333333', rel='44444444-4444-4444-8444-444444444444', invite='55555555-5555-4555-8555-555555555555', room='66666666-6666-4666-8666-666666666666';
 const q=window.qaSocialV2={a,b,peer,rel,invite,room,actor:null,enabled:true,calls:[],legacy:[],handoffs:[],delay:false,release:null,rows:{},count:3};
 const initial=()=>({profile:{friend_code:'ABCD2345',invite_code:'EFGH6789',presence_visibility:'friends'},friends:[],incoming:[],outgoing:[],blocked:[],battle_invites:[],referral:{applied:false,monthly_count:3,monthly_limit:10,reward_status:'pending'}});
 const person={user_id:peer,friend_code:'JKLM2345',presence:'offline'};
 q.rows[a]=initial();q.rows[b]={...initial(),profile:{friend_code:'PQRS2345',invite_code:'TUVW6789',presence_visibility:'hidden'}};
 const clone=x=>JSON.parse(JSON.stringify(x));
 const old=window.db.functions.invoke;
 window.db.functions.invoke=(service,p)=>{if(['mutual-friends','referral-rewards','friend-duel'].includes(service))q.legacy.push(service);return old(service,p)};
 window.db.auth.getSession=async()=>({data:{session:q.actor?{user:{id:q.actor},access_token:'fixture-'+q.actor}:null}});
 window.db.rpc=(name,args)=>{
  let token=null;const req={setHeader(k,v){if(k==='Authorization')token=v;return req},abortSignal(){return req},then(ok,fail){return (async()=>{
   const actor=token?.replace('Bearer fixture-','');if(!q.rows[actor])return{error:'unauthorized'};
   q.calls.push({name,args,actor});
   if(!q.enabled)return {data:{ok:false,reason:'UNAVAILABLE'}};
   const s=q.rows[actor];
   if(name==='get_social_overview'){const snapshot=clone(s);if(q.delay){q.delay=false;await new Promise(resolve=>q.release=resolve);q.release=null;}return{data:{ok:true,available:true,...snapshot}}}
   if(name==='search_user_by_friend_code')return{data:{ok:true,user:args.p_code===person.friend_code?person:null}};
   if(name==='send_friend_request')s.outgoing=[{id:rel,...person}];
   else if(name==='respond_friend_request'){if(args.p_action==='accept')s.friends=[person];s.incoming=[];s.outgoing=[];}
   else if(name==='remove_friend')s.friends=[];
   else if(name==='block_user'){s.friends=[];s.incoming=[];s.outgoing=[];s.blocked=[person]}
   else if(name==='unblock_user')s.blocked=[];
   else if(name==='update_presence_visibility')s.profile.presence_visibility=args.p_visibility;
   else if(name==='submit_invite_code'){s.referral.applied=true;s.referral.reward_status='pending';}
   else if(name==='battle_private_lobby_v2')return{data:{ok:true,cards:[{card_id:1,rarity:'N',copies:1}]}};
   else if(name==='invite_friend_to_battle'){s.battle_invites=[{id:invite,sender_id:actor,receiver_id:peer,expires_at:new Date(Date.now()+60000).toISOString(),status:'pending'}];return{data:{ok:true,roomId:room,inviteId:invite,status:'pending'}}}
   else if(name==='respond_battle_invite'){s.battle_invites=[];return{data:{ok:true,roomId:room,inviteId:invite,status:args.p_action==='accept'?'accepted':'declined'}}}
   else return{error:'unexpected'};
   return{data:{ok:true}};
  })().then(ok,fail)}};return req;
 };
 q.login=id=>{q.actor=id;window.user=id?{id}:undefined;document.dispatchEvent(new Event('mushiverse:profile-account'))};
 q.incoming=()=>{q.rows[q.actor].incoming=[{id:rel,...person}]};
 q.battle=()=>{q.rows[q.actor].battle_invites=[{id:invite,sender_id:peer,receiver_id:q.actor,expires_at:new Date(Date.now()+60000).toISOString(),status:'pending'}]};
 document.addEventListener('mushiverse:online-room-open-private',e=>q.handoffs.push(e.detail.roomId));
 const rawTimeout=window.setTimeout;window.setTimeout=(fn,ms,...args)=>rawTimeout(fn,q.fast&&ms===45000?300:ms,...args);
 q.login(null);
}"""

def visible(dialog, selector):
    expect(dialog.locator(selector)).to_be_visible(timeout=12000)

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start(); url=f'http://127.0.0.1:{server.server_port}/'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
        for width,height in [(320,568),(390,844),(428,926)]:
            page=browser.new_page(viewport={'width':width,'height':height},is_mobile=True,has_touch=True)
            page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
            page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false')")
            page.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
            page.goto(url,wait_until='domcontentloaded')
            page.wait_for_function("document.querySelector('#mvSocialV2Dialog')&&document.querySelector('[data-mv-header-friends]')")
            page.evaluate(FIXTURE);dialog=page.locator('#mvSocialV2Dialog');header=page.locator('#mv116Hud')
            page.locator('nav.nav [data-tab="profile"]').tap()
            page.wait_for_timeout(150)
            assert page.evaluate("qaSocialV2.calls.length") == 0, 'RPC called before auth restoration'
            expect(dialog).to_be_hidden(); page.evaluate("qaSocialV2.login(qaSocialV2.a)")
            friend=header.locator('[data-mv-header-friends]')
            expect(friend).to_be_visible(timeout=15000)
            profile_entry=page.locator('#mv86ProfileBody #mvProfileFriendsEntry')
            expect(profile_entry).to_have_text('フレンド (0)')
            profile_entry.tap()
            visible(dialog,'#mvSocialV2FriendCode');expect(dialog.locator('#mvSocialV2FriendCode')).to_have_text('ABCD2345')
            page.wait_for_function("document.querySelector('#mvSocialV2Refresh')&&!document.querySelector('#mvSocialV2Refresh').disabled")
            assert page.evaluate("document.querySelectorAll('dialog[open]').length") == 1
            assert page.evaluate("qaSocialV2.legacy.length") == 0, 'legacy endpoints invoked with V2 active'
            assert dialog.evaluate("e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.height<=innerHeight&&[...e.querySelectorAll('button,input,select')].filter(n=>n.getClientRects().length).every(n=>n.getBoundingClientRect().height>=44&&n.getBoundingClientRect().width>=44)}")
            dialog.locator('#mvSocialV2SearchInput').fill('O1234567')
            expect(dialog.get_by_role('button',name='検索する')).to_be_disabled()
            dialog.locator('#mvSocialV2SearchInput').fill('JKLM2345');dialog.get_by_role('button',name='検索する').tap()
            expect(dialog.get_by_role('button',name='申請する')).to_be_visible(timeout=12000);dialog.get_by_role('button',name='申請する').tap()
            dialog.locator('[data-view=requests]').tap()
            expect(dialog.get_by_role('button',name='取り消す')).to_be_visible(timeout=12000);dialog.get_by_role('button',name='取り消す').tap()
            page.evaluate("qaSocialV2.incoming()");dialog.locator('#mvSocialV2Refresh').tap()
            expect(dialog.get_by_role('button',name='承認する',exact=True)).to_be_visible(timeout=12000);dialog.get_by_role('button',name='承認する',exact=True).tap()
            page.evaluate("qaSocialV2.fast=true")
            dialog.locator('[data-view=friends]').tap()
            page.evaluate("qaSocialV2.rows[qaSocialV2.a].friends[0].presence='online'")
            expect(dialog.get_by_text('オンライン',exact=True)).to_be_visible(timeout=12000)
            page.evaluate("qaSocialV2.fast=false")
            dialog.locator('#mvSocialV2Visibility').select_option('hidden');dialog.get_by_role('button',name='保存する').tap()
            page.wait_for_function("qaSocialV2.rows[qaSocialV2.a].profile.presence_visibility==='hidden'")
            page.evaluate("document.dispatchEvent(new CustomEvent('mushiverse:online-room-availability',{detail:{privateAvailable:true}}))")
            expect(dialog.get_by_role('button',name='対戦を申し込む')).to_be_visible(timeout=12000);dialog.get_by_role('button',name='対戦を申し込む').tap()
            expect(dialog.locator('#mvSocialV2Cards button')).to_be_visible(timeout=12000);dialog.locator('#mvSocialV2Cards button').tap()
            expect(dialog.get_by_text('残り ',exact=False)).to_be_visible(timeout=12000)
            dialog.get_by_role('button',name='取り消す').tap()
            page.evaluate("qaSocialV2.battle()");dialog.locator('#mvSocialV2Refresh').tap()
            dialog.get_by_role('button',name='承認して対戦').tap();dialog.locator('#mvSocialV2Cards button').tap()
            expect(dialog).to_be_hidden(timeout=12000);assert page.evaluate("qaSocialV2.handoffs[0]===qaSocialV2.room")
            header.locator('[data-mv-header-action=social-v2-invite]').tap()
            visible(dialog,'#mvSocialV2InviteCode');expect(dialog.locator('#mvSocialV2InviteProgress')).to_have_text('3 / 10')
            expect(dialog.locator('[data-view=referral]')).to_be_enabled()
            page.wait_for_function("document.querySelector('#mvSocialV2ReferralInput')&&!document.querySelector('#mvSocialV2ReferralInput').disabled")
            page.evaluate("qaSocialV2.fast=true")
            dialog.locator('[data-view=referral]').tap()
            dialog.locator('#mvSocialV2ReferralInput').fill('JKLM2345')
            page.evaluate("qaSocialV2.rows[qaSocialV2.a].referral.monthly_count=4")
            page.wait_for_timeout(750)
            expect(dialog.locator('#mvSocialV2InviteProgress')).to_have_text('3 / 10')
            expect(dialog.locator('#mvSocialV2ReferralInput')).to_have_value('JKLM2345')
            dialog.locator('#mvSocialV2ReferralInput').evaluate('e=>e.blur()')
            expect(dialog.locator('#mvSocialV2InviteProgress')).to_have_text('4 / 10',timeout=12000)
            expect(dialog.locator('#mvSocialV2ReferralInput')).to_have_value('JKLM2345')
            page.evaluate("qaSocialV2.fast=false")
            dialog.locator('#mvSocialV2ReferralInput').fill('EFGH6789');expect(dialog.locator('#mvSocialV2Register')).to_be_disabled()
            dialog.locator('#mvSocialV2ReferralInput').fill('JKLM2345');dialog.locator('#mvSocialV2Register').tap()
            expect(dialog.get_by_text('登録済みです。',exact=False)).to_be_visible(timeout=12000);expect(dialog.locator('#mvSocialV2ReferralInput')).to_have_count(0)
            dialog.locator('[data-view=friends]').tap()
            page.once('dialog',lambda native:native.accept());dialog.get_by_role('button',name='ブロック',exact=True).tap()
            expect(dialog.get_by_role('button',name='ブロック解除')).to_be_visible(timeout=12000);dialog.get_by_role('button',name='ブロック解除').tap()
            expect(dialog.get_by_text('ブロック中の相手はいません。',exact=True)).to_be_visible(timeout=12000)
            page.evaluate("qaSocialV2.delay=true");dialog.locator('#mvSocialV2Refresh').tap()
            page.wait_for_function("typeof qaSocialV2.release==='function'")
            page.evaluate("qaSocialV2.login(qaSocialV2.b);qaSocialV2.release()")
            expect(dialog).to_be_hidden();expect(friend).to_be_visible(timeout=12000);friend.tap()
            visible(dialog,'#mvSocialV2FriendCode');expect(dialog.locator('#mvSocialV2FriendCode')).to_have_text('PQRS2345')
            assert page.evaluate("qaSocialV2.calls.filter(x=>x.name==='submit_invite_code').length") == 1
            page.evaluate("document.body.classList.add('mv128Kids')");expect(dialog).to_be_hidden()
            page.close()
        browser.close()
print('Social V2 real mobile views 320/390/428: auth gate, legacy exclusion, exact ID, request/cancel/accept/block, hidden, manual battle handoff, referral cap display/no local payout, owner switch, child mode, touch targets.')
