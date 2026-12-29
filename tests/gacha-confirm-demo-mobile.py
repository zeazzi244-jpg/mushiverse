"""Actual SSR and validated LR mechanical reveal with approved decoded audio.
Offline fixture only: captures compositor and both existing WebAudio contexts."""
import asyncio
from base64 import b64decode
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from threading import Thread
from time import monotonic
import re
from playwright.async_api import async_playwright,expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

AUDIO_TAP="""
(()=>{
 const taps=new Map(),starts=[],original=AudioNode.prototype.connect;
 const originalStart=AudioBufferSourceNode.prototype.start;
 AudioBufferSourceNode.prototype.start=function(...args){
  if(this.buffer)starts.push({duration:this.buffer.duration,loop:this.loop});
  return originalStart.apply(this,args);
 };
 let mixer,sink,rec,done;
 const links=new Map();
 function attach(context,tap){
  if(!mixer||links.has(context))return;
  const source=mixer.createMediaStreamSource(tap.stream);original.call(source,sink);links.set(context,source);
 }
 AudioNode.prototype.connect=function(destination,...args){
  const result=original.call(this,destination,...args);
  try{
   if(this.context!==mixer&&destination===this.context.destination&&typeof this.context.createMediaStreamDestination==='function'){
    let tap=taps.get(this.context);
    if(!tap){tap=this.context.createMediaStreamDestination();taps.set(this.context,tap);}
    original.call(this,tap);attach(this.context,tap);
   }
  }catch{}
  return result;
 };
 window.qaGachaAudio={
  starts,
  async start(){
   try{
    const C=window.AudioContext||window.webkitAudioContext;mixer=new C();sink=mixer.createMediaStreamDestination();
    await mixer.resume();for(const [context,tap] of taps)attach(context,tap);
    rec=new MediaRecorder(sink.stream,{mimeType:'audio/webm;codecs=opus'});
    const pieces=[];rec.ondataavailable=e=>{if(e.data.size)pieces.push(e.data);};
    done=new Promise(resolve=>rec.onstop=()=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>resolve(null);reader.readAsDataURL(new Blob(pieces,{type:'audio/webm'}));});
    rec.start();return true;
   }catch{return false;}
  },
  async stop(){if(!rec)return null;if(rec.state!=='inactive')rec.stop();const result=await done;await mixer.close();return result;}
 };
})();
"""
OUT=Path("rarity-artifacts");OUT.mkdir(exist_ok=True)

async def capture(url,scratch):
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        page=await browser.new_page(viewport={"width":428,"height":926},device_scale_factor=1,is_mobile=True,has_touch=True,reduced_motion="no-preference")
        async def offline(route):
            if route.request.url.startswith(url+"/"):await route.continue_()
            else:await route.abort()
        await page.route("**/*",offline)
        locale="ja" if environ.get("RARITY_CAPTURE_LOCALE","ja")=="ja" else "en"
        await page.add_init_script(f"localStorage.setItem('mushiverse-language-v1','{locale}');localStorage.setItem('mushiverse-screen-ambience','true');localStorage.setItem('mushiverse-gacha-mute','false');localStorage.setItem('mushiverse-gacha-volume','0.55');localStorage.setItem('mushiverse-tap-sounds-enabled','true')")
        await page.add_init_script(AUDIO_TAP)
        await page.add_init_script(path="tests/fixtures/gacha-confirm-wallet.js")
        await page.goto(url,wait_until="domcontentloaded")
        await page.wait_for_function("typeof window.mushiversePresentSettledGacha==='function'&&window.mushiverseClassicCards?.length>=100")
        await page.evaluate("qaGacha.setup();Math.random=()=>0")
        await page.locator('nav [data-tab="gacha"]').tap()
        single=page.locator("#mvPaidCoinSingle")
        await expect(single).to_have_attribute("data-draw-source","legacy",timeout=6000)
        # Approved looping audio must be decoded and played, not substituted.
        await page.wait_for_function("qaGachaAudio.starts.some(x=>x.loop&&Math.abs(x.duration-82.285708)<.08)",timeout=8000)
        await page.screenshot(path=str(OUT/"gacha-wood-cabinet.png"),animations="allow",scale="css")
        cdp=await page.context.new_cdp_session(page);frames=[];recording=True;start=monotonic()
        async def frame_event(event):
            t=monotonic()-start
            if recording:frames.append((t,b64decode(event["data"])))
            try:await cdp.send("Page.screencastFrameAck",{"sessionId":event["sessionId"]})
            except Exception:pass
        cdp.on("Page.screencastFrame",frame_event)
        audio_started=await page.evaluate("async()=>await qaGachaAudio.start()")
        assert audio_started,"actual recording mixer failed"
        start=monotonic();await cdp.send("Page.startScreencast",{"format":"jpeg","quality":86,"maxWidth":428,"maxHeight":926,"everyNthFrame":1})
        await asyncio.sleep(.7)
        await single.tap()
        role=page.locator(".mvGachaConfirmMechanism")
        overlay=page.locator("#mv88Reveal");alba=page.locator(".mvAlbaRevealDialog")
        await expect(overlay).to_be_visible();await expect(role).to_have_count(0)
        await overlay.locator('.mv88CapsuleCell').first.tap()
        await expect(role).to_be_visible(timeout=7000)
        await expect(role).to_have_attribute("data-confirm-tier","SSR")
        await page.wait_for_function("qaGachaAudio.starts.filter(x=>!x.loop&&Math.abs(x.duration-1.776)<.15).length===1",timeout=2500)
        await asyncio.sleep(.12)
        await page.screenshot(path=str(OUT/"SSR-confirm-role.png"),animations="allow",scale="css")
        await asyncio.sleep(.92)
        await overlay.locator(".mv88Close").tap();await expect(overlay.locator(".mv88Card-SSR")).to_have_count(1)
        await asyncio.sleep(.28);await overlay.locator(".mv88Close").tap()
        await expect(overlay).to_have_count(0)
        await page.evaluate("qaGacha.rarity='LR';qaGacha.setFunds(550,0)")
        await expect(single).to_have_attribute("data-draw-source","shared",timeout=3000)
        await single.tap()
        await expect(overlay).to_be_visible();await expect(alba).to_have_count(0)
        await overlay.locator('.mv88CapsuleCell').first.tap()
        await expect(role).to_have_attribute("data-confirm-tier","LR")
        await page.wait_for_function("qaGachaAudio.starts.filter(x=>!x.loop&&Math.abs(x.duration-1.776)<.15).length===2",timeout=2500)
        await asyncio.sleep(.88)
        await page.screenshot(path=str(OUT/"LR-confirm-role.png"),animations="allow",scale="css")
        await expect(overlay.locator(".mv88IndividualCard .mv88IndividualArt")).to_be_visible(timeout=4000)
        await expect(overlay.locator(".mv88IndividualCard .mv88LegendSerial")).to_contain_text("001/003")
        await asyncio.sleep(.68)
        actual_events=await page.evaluate("qaGacha.events.filter(e=>e.type==='mushiverse:gacha-confirmed-high-rarity').map(e=>e.detail)")
        assert actual_events==[{"rarity":"SSR","count":1},{"rarity":"LR","count":1}],actual_events
        duration=monotonic()-start;recording=False;await cdp.send("Page.stopScreencast")
        audio=await page.evaluate("async()=>await qaGachaAudio.stop()")
        pairs=sorted(frames,key=lambda x:x[0]);assert len(pairs)>35 and 7<duration<18,(len(pairs),duration)
        await browser.close()
    timeline=scratch/"frames.txt";paths=[]
    for i,(timestamp,raw) in enumerate(pairs):
        path=scratch/f"frame-{i:04}.jpg";path.write_bytes(raw);paths.append(path)
    with timeline.open("w") as f:
        for i,(timestamp,_) in enumerate(pairs):
            end=pairs[i+1][0] if i+1<len(pairs) else duration
            f.write(f"file '{paths[i]}'\nduration {max(.002,end-(0 if i==0 else timestamp)):.6f}\n")
        f.write(f"file '{paths[-1]}'\n")
    assert audio,"recorded audio missing"
    audio_path=scratch/"real-audio.webm";audio_path.write_bytes(b64decode(audio.split(",",1)[1]))
    probe=run(["ffmpeg","-hide_banner","-i",str(audio_path),"-af","volumedetect","-f","null","-"],capture_output=True,text=True)
    peak=re.search(r"max_volume:\s*(-?\d+(?:\.\d+)?) dB",probe.stderr)
    assert peak and float(peak[1])>-65,"audio graph captured silence"
    output=OUT/"MUSHIVERSE_actual_gacha_confirm.mp4"
    run(["ffmpeg","-loglevel","error","-y","-f","concat","-safe","0","-i",str(timeline),"-i",str(audio_path),"-af","apad","-c:a","aac","-b:a","128k","-vf","fps=25","-c:v","libx264","-preset","fast","-crf","22","-pix_fmt","yuv420p","-movflags","+faststart","-t",f"{duration:.3f}",str(output)],check=True)
    actual=float(run(["ffprobe","-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",str(output)],capture_output=True,text=True,check=True).stdout.strip())
    assert actual>7 and actual<18
    print(f"Actual gacha role demo: {actual:.2f}s, {len(pairs)} compositor frames, actual gold and platinum confirmed roles once each; approved Guitar × EDM Fusion V4 82.286s loop / 1.776s confirm sources observed; recorded audio peak {peak[1]} dB.")

with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server,TemporaryDirectory() as tmp:
    Thread(target=server.serve_forever,daemon=True).start()
    asyncio.run(capture(f"http://127.0.0.1:{server.server_port}",Path(tmp)))
