from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from datetime import datetime,timezone
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
out=Path('captures');out.mkdir(exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as srv:
 Thread(target=srv.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{srv.server_port}/'
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=__import__('os').environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--mute-audio'])
  p=browser.new_page(viewport={'width':440,'height':956},device_scale_factor=3,is_mobile=True,has_touch=True,reduced_motion='reduce',locale='ja-JP')
  p.set_default_timeout(10000)
  p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url) else r.abort())
  p.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-screen-ambience','false');localStorage.setItem('mushiverse-solo-tutorial-v1:user:gacha-role-a','done');")
  p.add_init_script(path='tests/fixtures/gacha-confirm-wallet.js')
  p.goto(url,wait_until='domcontentloaded')
  p.wait_for_function("window.mushiverseClassicCards?.length===100&&window.mushiverseOriginalCards?.length===200&&typeof window.mushiverseOpenBattlePreview==='function'")
  p.evaluate("""()=>{qaGacha.setup();qaGacha.setFunds(500,0);qaGacha.nextEdition=4;
  const k='mushiverse-v77-game:user:gacha-role-a',s=JSON.parse(localStorage.getItem(k));
  const cat=[...mushiverseClassicCards,...window.mushiverseArchivedCards,...window.mushiverseOriginalCards];
  const ssr=cat.filter(c=>c.rarity==='SSR').sort((a,b)=>Number(b.name==='黒皇クワガタ')-Number(a.name==='黒皇クワガタ')).slice(0,5), sr=cat.filter(c=>c.rarity==='SR').slice(0,5);
  s.cards=[...ssr,...sr,...cat.filter(c=>c.rarity==='R').slice(0,5),...cat.filter(c=>c.rarity==='N').slice(0,15)].map(c=>({id:c.id,name:c.name,rarity:c.rarity}));
  localStorage.setItem(k,JSON.stringify(s));document.dispatchEvent(new Event('mushiverse:profile-account'));}""")
  p.wait_for_timeout(5000)
  def shot(name):
   p.evaluate("Promise.all(Array.from(document.querySelectorAll('img')).filter(i=>{const r=i.getBoundingClientRect();return r.width>0&&r.height>0&&r.top<innerHeight&&r.bottom>0}).map(i=>i.decode().catch(()=>{})))")
   p.wait_for_timeout(300)
   p.screenshot(path=str(out/(name+'.png')),animations='disabled')
   print('CAPTURE',name,flush=True)
  p.locator('nav [data-tab=collection]').tap()
  p.wait_for_selector('#mv90CardList .mv90Tile');p.locator('#mv90Sort').select_option('rarity');p.locator('#mv90Filter').select_option('owned');p.locator('#mv90CardList .mv90Tile').first.evaluate("e=>e.scrollIntoView({block:'start'})");shot('03_cards')
  # Highest tier owned card detail, actual card renderer
  p.locator('#mv90Search').fill('黒皇クワガタ')
  p.locator('#mv90CardList .mv90Tile').first.tap()
  p.wait_for_selector('#mv90Dialog .mvCardFace');shot('04_detail')
  p.locator('#mv90Dialog .mv90Close').tap()
  p.locator('nav [data-tab=gacha]').tap()
  p.wait_for_selector('#mv101Machine')
  p.evaluate('window.scrollTo(0,0)');p.locator('#mvImmersiveOpen').tap();p.wait_for_selector('#mv101Machine.mvImmersive');shot('02_gacha');p.locator('#mvImmersiveClose').tap()
  p.locator('nav [data-tab=profile]').tap()
  guide=p.locator('#mvKuromuGuide')
  guide.locator('summary').tap()
  guide.locator('summary').evaluate("e=>e.scrollIntoView({block:'start'})")
  shot('05_kuromu')
  p.locator('#mvBattleNav').tap()
  d=p.locator('.mvBattleV1Dialog');expect(d).to_be_visible()
  if d.locator('.soloTutorial').is_visible():
   d.locator('[data-tutorial-sample="0"]').tap();d.locator('[data-tutorial-hand="paper"]').tap();d.locator('[data-tutorial-skill="true"]').tap();d.locator('[data-tutorial-done="true"]').tap()
  d.locator('.soloRosterRow').first.tap()
  shot('06_battle_prep')
  p.clock.install()
  p.clock.pause_at(datetime.fromtimestamp((p.evaluate('Date.now()')+1000)/1000,timezone.utc))
  d.locator('.rpsPrimary').evaluate('e=>e.click()');p.clock.run_for(3000)
  expect(d.locator('.rpsArena')).to_be_visible()
  p.screenshot(path=str(out/'01_battle.png'),animations='disabled')
  print('CAPTURE 01_battle',flush=True)
  browser.close()

# iPhone high-resolution accepted portrait; preserve actual source frame without cropping.
from PIL import Image,ImageDraw,ImageFont
final=Path('store-iphone');final.mkdir(exist_ok=True)
titles={
 '01_battle':('じゃんけんで激突！','読み合いと必殺技で勝利をつかめ'),
 '02_gacha':('新しい昆虫と出会おう','ガチャでカードを集めよう'),
 '03_cards':('全400種類の昆虫カード','お気に入りのカードを見つけよう'),
 '04_detail':('自分だけの最強の昆虫へ','得意な手と必殺技をチェック'),
 '05_kuromu':('公式ナビゲーター クロム','ムシバースの冒険を案内！'),
}
W,H=1320,2868
font='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
f_title=ImageFont.truetype(font,68,index=0);f_sub=ImageFont.truetype(font,38,index=0);f_brand=ImageFont.truetype(font,36,index=0)
for name,(title,sub) in titles.items():
 im=Image.open(out/(name+'.png')).convert('RGB')
 assert im.size==(W,H),im.size
 bg=Image.new('RGB',(W,H),'#071910');d=ImageDraw.Draw(bg)
 for y in range(H):
  k=y/(H-1);d.line((0,y,W,y),fill=(int(8+10*k),int(29+12*k),int(20+4*k)))
 d.text((W//2,50),'MUSHIVERSE',font=f_brand,fill='#d8be83',anchor='mm')
 d.text((W//2,135),title,font=f_title,fill='#fff4d0',anchor='mm')
 d.text((W//2,220),sub,font=f_sub,fill='#e7cea0',anchor='mm')
 d.line((105,280,W-105,280),fill='#c8a056',width=4)
 # Actual in-use UI occupies the majority; fit uniformly, no recreated UI.
 sw=1160;sh=round(H/W*sw);sc=im.resize((sw,sh),Image.Resampling.LANCZOS);x=(W-sw)//2;y=307
 d.rounded_rectangle((x-10,y-10,x+sw+10,y+sh+10),radius=23,fill='#b59a58')
 bg.paste(sc,(x,y))
 assert y+sh < H
 bg.save(final/('MUSHIVERSE_AppStore_'+name+'.jpg'),quality=94,subsampling=0,optimize=True)
 assert Image.open(final/('MUSHIVERSE_AppStore_'+name+'.jpg')).size==(W,H)
print('STORE_IPHONE_READY',len(titles),'1320x2868 RGB JPEG')
