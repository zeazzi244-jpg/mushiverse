"""Real headless Chromium/WebGL on iPhone CSS viewports. All network traffic is local."""
from functools import partial
from datetime import datetime,timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

out=Path("test-artifacts/solo3d");out.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        for width,height,backend,assist in [(428,926,"webgl",False),(320,568,"webgl",True),(428,926,"software",False),(428,926,"art",False)]:
            unsupported=backend!="webgl"
            page=browser.new_page(viewport={"width":width,"height":height},device_scale_factor=1,is_mobile=True,has_touch=True,reduced_motion="reduce")
            page.route("**/*",lambda route: route.continue_() if route.request.url.startswith(url+"/") else route.abort())
            # Mock the SDK at the actual initialization entry, not merely
            # window.user. Foreground resync reads the closure-owned client.
            page.route("**/assets/vendor/supabase/supabase.js",lambda r:r.fulfill(content_type="application/javascript",body="""
window.supabase={createClient(){const user={id:'3d-fixture',email:'fixture@example.invalid'};
const session={user,access_token:'fixture-only'};
return {auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},async getSession(){return {data:{session},error:null}},async getUser(){return {data:{user},error:null}}},functions:{async invoke(){return {error:'fixture offline'}}},async rpc(){return {data:[],error:null}}};}};
"""))
            page.add_init_script("""localStorage.setItem('mushiverse-language-v1','ja');
localStorage.setItem('mushiverse-battle-mute','true');
localStorage.setItem('mushiverse-screen-ambience','false');
window.__stageDraws=0;window.__stagePixels=[];const original=WebGLRenderingContext.prototype.drawArrays,indexed=WebGLRenderingContext.prototype.drawElements;
window.__stageRaster={webgl:{detached:0,connected:0},software:{detached:0,connected:0}};
const glClear=WebGLRenderingContext.prototype.clear,swClear=CanvasRenderingContext2D.prototype.clearRect;
function countRaster(ctx,backend){if(ctx.canvas.classList.contains('solo3dCanvas'))window.__stageRaster[backend][ctx.canvas.isConnected?'connected':'detached']++;}
WebGLRenderingContext.prototype.clear=function(...args){countRaster(this,'webgl');return glClear.apply(this,args)};
CanvasRenderingContext2D.prototype.clearRect=function(...args){countRaster(this,'software');return swClear.apply(this,args)};
function audit(fn,countArg,args){window.__stageDraws++;const result=fn.apply(this,args);
if(this.canvas.classList.contains('solo3dCanvas')&&args[countArg]>96&&window.__stagePixels.length<2){const b=new Uint8Array(this.drawingBufferWidth*this.drawingBufferHeight*4);this.readPixels(0,0,this.drawingBufferWidth,this.drawingBufferHeight,this.RGBA,this.UNSIGNED_BYTE,b);let n=0;for(let i=3;i<b.length;i+=4)if(b[i])n++;window.__stagePixels.push(n);}
return result;}
WebGLRenderingContext.prototype.drawArrays=function(...args){return audit.call(this,original,2,args)};WebGLRenderingContext.prototype.drawElements=function(...args){return audit.call(this,indexed,1,args)};
""")
            if unsupported:
                page.add_init_script("""const real=HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext=function(type,...args){if(type==='webgl')return null;return real.call(this,type,...args)}""")
                if backend=="art":
                    page.add_init_script("""const real=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(type==='2d'&&this.classList.contains('solo3dCanvas'))return null;return real.call(this,type,...args)}""")
            page.goto(url,wait_until="domcontentloaded")
            page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function'")
            page.wait_for_function("window.user?.id==='3d-fixture'")
            page.evaluate("""()=>{Math.random=()=>.99;const cards=window.mushiverseGachaCatalogue.slice(0,2).map(([name,rarity])=>({name,rarity}));localStorage.setItem('mushiverse-v77-game:user:3d-fixture',JSON.stringify({coins:70,cards}));}""")
            if assist: page.evaluate('window.mushiverseHasDuelSeraph=()=>true')
            if backend=="webgl" and width==428:
                # Real mobile Chromium JS run before the virtual battle clock.
                # Angles vary continuously, but only model pose/LOD may cause
                # an expensive support-geometry extraction.
                support_stats=page.evaluate("""async()=>{const mod=await import('./js/solo-3d-stage.mjs'),cache=mod.createPilotSupportCache();const begin=performance.now();let calls=0;
                for(const id of ['神威クワガタ','嵐峰角ヴォルネ'])for(const high of [false,true])for(let i=0;i<40;i++){const card={id};const base=mod.solo3dPose('player','ready',null,1,card);const p=mod.groundedPilotPose(card,{...base,yaw:-.32+i*.007,roll:.18*Math.sin(i*.19),tilt:.30*Math.cos(i*.17)},high,cache);if(!Number.isFinite(p.z))throw Error('bad pilot ground');calls++;}
                const result={...cache.metrics(),calls,elapsedMs:performance.now()-begin};cache.clear();return {...result,released:cache.metrics().bytes===0};}""")
                assert support_stats["calls"]==160 and support_stats["builds"]==4 and support_stats["count"]==4,support_stats
                assert support_stats["bytes"]<=1024*1024 and support_stats["released"],support_stats
                print("Pilot support mobile Chromium",support_stats)
            page.clock.install()
            page_errors=[]
            page.on('pageerror',lambda e:page_errors.append(str(e)))
            page.evaluate('''()=>{window.__battleTimerLog=[];const t=window.setTimeout,c=window.clearTimeout;window.setTimeout=function(fn,ms,...args){if(fn?.name==='updateClock'){const id=t(()=>{window.__battleTimerLog.push(['tick',Date.now(),document.hidden]);fn()},ms,...args);window.__battleTimerLog.push(['set',Date.now(),ms,id]);return id}return t(fn,ms,...args)};window.clearTimeout=function(id){return c(id)}}''')
            page.locator("#mvBattleNav").tap()
            d=page.locator(".mvBattleV1Dialog")
            expect(d).to_be_visible()
            expect(page.locator("#mvDuel")).to_have_count(0)
            d.locator('[data-tutorial-skip="true"]').tap()
            d.locator(".soloRosterRow").first.tap()
            expect(d.locator('.solo3dChoice[data-mode="3d"]')).to_have_attribute("aria-pressed","true")
            if assist: d.locator(".soloAssist input").check()

            # Pause the virtual clock; slow software WebGL/screenshot work
            # otherwise advances real time into the next round before assertion.
            pause_time=datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc)
            page.clock.pause_at(pause_time)
            d.locator(".rpsPrimary").evaluate("e=>e.click()")
            expect(d.locator(".soloIntro")).to_have_text("READY")
            page.clock.run_for(3000)
            expect(d.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
            expect(d.locator(".mvBattleV1Panel")).to_have_count(2)
            arena=d.locator(".rpsArena")
            if backend=="art":
                expect(arena).to_have_attribute("data-visual-mode","art")
                expect(d.locator(".solo3dFallback")).to_be_visible()
                expect(d.locator(".rpsCard img")).to_have_count(2)
                assert page.evaluate("window.__stageDraws") == 0
            else:
                expect(arena).to_have_attribute("data-visual-mode","3d")
                expect(arena).to_have_attribute("data-renderer",backend)
                expect(arena.locator(".solo3dCanvas")).to_have_count(1)
                expect(arena.locator(".rpsCard img")).to_have_count(0)
                assert arena.locator(".solo3dCanvas").evaluate("e=>getComputedStyle(e).position")=="absolute"
                assert arena.locator(".rpsCard").evaluate_all("els=>els.every(e=>getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)'&&getComputedStyle(e).backgroundImage==='none')"),"3D overlays must be transparent"
                if assist:
                    expect(arena.locator(".solo3dAssist")).to_be_visible()
                    expect(arena).to_have_attribute("data-mythic","true")
                else:
                    expect(arena.locator(".solo3dAssist")).to_have_count(0)


                if backend=="webgl":
                    assert page.evaluate("window.__stageDraws")>=2
                    # Capture rasterization immediately during drawArrays because
                    # the production stage uses preserveDrawingBuffer=false.
                    pixels=page.evaluate("window.__stagePixels")
                    assert len(pixels)==2 and pixels[0]>100 and pixels[1]>pixels[0]+100,pixels
                    print("WebGL",width,"draws",page.evaluate("window.__stageDraws"),"alpha pixels",pixels)
                else:
                    assert page.evaluate("window.__stageDraws")==0
                    pixels=arena.locator('.solo3dCanvas').evaluate("""c=>{const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let l=0,r=0;for(let i=3;i<a.length;i+=4)if(a[i]>=250){if(((i-3)/4)%c.width<c.width/2)l++;else r++;}return [l,r];}""")
                    assert min(pixels)>100,pixels
                    print("Software mesh",width,"opaque left/right pixels",pixels)
                # A live control/language rebuild detaches then reattaches
                # the canvas. Exactly one attached render, never a discarded
                # background raster (measured inside the actual context).
                raster_delta=page.evaluate("""backend=>{const before={...window.__stageRaster[backend]};document.dispatchEvent(new Event('mushiverse:language-changed'));const after=window.__stageRaster[backend];return {detached:after.detached-before.detached,connected:after.connected-before.connected};}""",backend)
                assert raster_delta=={"detached":0,"connected":1},(backend,width,raster_delta)
                print("Control rebuild raster count",backend,width,raster_delta)
                page.screenshot(path=str(out/f"battle-{width}-{backend}.png"))
                assert arena.bounding_box()["height"]>=120
                # Actual 3D arcade layout: HUD above arena, timer within it,
                # full-sized hand targets below, no card frames on the models.
                hud=d.locator(".mvBattleV1Panels").bounding_box()
                field=arena.bounding_box();clock=d.locator("#mvBattleV1ChoiceTimer").bounding_box()
                assert hud["y"]+hud["height"]<=field["y"]+1
                assert field["y"]<=clock["y"] and clock["y"]+clock["height"]<=field["y"]+field["height"]+1
                assert abs(clock["x"]+clock["width"]/2-field["x"]-field["width"]/2)<=2
                assert d.locator(".mvBattleV1Hands button").evaluate_all("els=>els.every(e=>e.getBoundingClientRect().width>=44&&e.getBoundingClientRect().height>=44)")
                hands=d.locator(".soloDuelHands").bounding_box()
                assert hands["y"]+hands["height"]<=height+1,(width,hands)
            if backend!="art" and not assist:
                # Backgrounded WebView may re-render for preference/account
                # events. This is not context loss and must keep the 3D mode.
                page.evaluate("""()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));document.dispatchEvent(new Event('mushiverse:language-changed'));}""")
                page.clock.run_for(3000)
                expect(arena).to_have_attribute("data-visual-mode","3d")
                expect(d.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
                page.evaluate("""()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'));}""")
                expect(arena).to_have_attribute("data-visual-mode","3d")
                assert page.evaluate("window.user?.id")== "3d-fixture"
                if backend=="webgl":expect(d.locator(".solo3dFallback")).to_have_count(0)
            d.locator('[data-hand="scissors"]').evaluate('e=>e.click()')
            expect(d.locator("#mvBattleV1ChoiceTimer")).to_have_count(0)
            try:
                expect(d.locator(".rpsRoundReadout")).to_be_visible()
            except Exception:
                print("Timer diagnostics:",page.evaluate("({now:Date.now(),hidden:document.hidden,owner:window.user?.id,log:__battleTimerLog.slice(-30)})"),page_errors)
                raise
            if backend!="art":
                expect(arena).to_have_attribute("data-visual-mode","3d")
                page.screenshot(path=str(out/f"impact-{width}-{backend}.png"))
                if assist:
                    # Simulate context loss without changing the settled turn.
                    page.evaluate("""()=>{const gl=document.querySelector('.solo3dCanvas').getContext('webgl');gl.getExtension('WEBGL_lose_context').loseContext();}""")
                    page.clock.run_for(5)
                    expect(arena).to_have_attribute("data-renderer","software",timeout=5000)
                    expect(arena).to_have_attribute("data-visual-mode","3d")
                    expect(arena.locator(".rpsCard img")).to_have_count(0)
                    expect(d.locator(".soloRendererTag")).to_contain_text("3D")
            page.clock.run_for(550)
            expect(d.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
            assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:3d-fixture')).coins===70")
            if backend!="art" and not assist:
                for _ in range(20):
                    if d.locator(".rpsResult").count():break
                    d.locator('[data-hand="scissors"]').evaluate('e=>e.click()')
                    expect(d.locator(".rpsRoundReadout")).to_be_visible()
                    page.clock.run_for(550)
                expect(d.locator(".rpsResult")).to_be_visible()
                expect(arena).to_have_attribute("data-visual-mode","3d")
                expect(d.locator(".mvBattleV1Panel")).to_have_count(2)
                page.screenshot(path=str(out/f"ko-428-{backend}.png"))
                won_balance=page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:3d-fixture')).coins")
                d.locator(".rpsResult .rpsPrimary").evaluate("e=>e.click()")
                expect(d.locator(".soloIntro")).to_have_text("READY")
                page.clock.run_for(3000)
                expect(arena).to_have_attribute("data-visual-mode","3d")
                expect(d.locator("#mvBattleV1ChoiceTimer")).to_contain_text("10")
                assert page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:3d-fixture')).coins")==won_balance

            d.locator(".mvBattleV1Top button").last.evaluate('e=>e.click()')
            expect(d).not_to_be_visible()
            page.close()
        browser.close()
print("iPhone CSS 428/320 3D, no-WebGL software mesh/context-loss recovery and final canvas-unavailable card fallback, 1v1 controls and local coin isolation passed.")
