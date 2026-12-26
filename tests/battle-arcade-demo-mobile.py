"""Offline actual close card duel: genuine alternating turns, low HP, 3-second
pressure and special. CDP screencast records compositor frames at real times;
tap the existing WebAudio graph rather than make substitute music."""
import asyncio
from base64 import b64decode
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from threading import Thread
from time import monotonic
import re
from playwright.async_api import async_playwright,expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

AUDIO_TAP = """
(() => {
  // Tap only the existing audio engine graph. No new musical material.
  const sinks=new Map(), connect=AudioNode.prototype.connect;
  AudioNode.prototype.connect=function(destination,...args){
    const ret=connect.call(this,destination,...args);
    try{
      if(destination===this.context.destination&&typeof this.context.createMediaStreamDestination==='function'){
        let sink=sinks.get(this.context);
        if(!sink){sink=this.context.createMediaStreamDestination();sinks.set(this.context,sink);}
        connect.call(this,sink);
      }
    }catch{}
    return ret;
  };
  window.qaArcadeAudio={
    start(){
      const sink=[...sinks.values()].at(-1);
      if(!sink)return false;
      try{
        this.rec=new MediaRecorder(sink.stream,{mimeType:'audio/webm;codecs=opus'});
        const pieces=[];
        this.rec.ondataavailable=e=>{if(e.data.size)pieces.push(e.data);};
        this.done=new Promise(resolve=>this.rec.onstop=()=>{
          const reader=new FileReader();reader.onload=()=>resolve(reader.result);
          reader.onerror=()=>resolve(null);reader.readAsDataURL(new Blob(pieces,{type:'audio/webm'}));
        });
        this.rec.start();return true;
      }catch{return false;}
    },
    async stop(){
      if(!this.rec)return null;
      if(this.rec.state!=='inactive')this.rec.stop();
      return await this.done;
    }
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
        await page.add_init_script(f"localStorage.setItem('mushiverse-language-v1','{locale}');localStorage.setItem('mushiverse-solo-tutorial-v1:user:arcade-demo','done');localStorage.setItem('mushiverse-battle-mute','false');localStorage.setItem('mushiverse-battle-volume','0.75');localStorage.setItem('mushiverse-screen-ambience','false');")
        await page.add_init_script(AUDIO_TAP)
        await page.add_init_script(path="tests/fixtures/approved-battle-audio-spy.js")
        await page.goto(url,wait_until="domcontentloaded")
        await page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function' && window.mushiverseGachaCatalogue?.length>100")
        await page.evaluate("""()=>{
          window.user={id:'arcade-demo'};
          const [name,rarity]=window.mushiverseGachaCatalogue.find(c=>c[1]==='SSR');
          localStorage.setItem('mushiverse-v77-game:user:arcade-demo',JSON.stringify({coins:70,cards:[{name,rarity}]}));
          // Only the independent CPU choice is deterministic for this fixture.
          Math.random=()=>.99;
        }""")
        await page.locator("#mvBattleNav").tap()
        d=page.locator(".mvBattleV1Dialog");await expect(d).to_be_visible()
        await d.locator(".soloRosterRow[data-rarity=SSR]").first.tap()
        await d.locator(".rpsPrimary").tap()
        clock=d.locator("#mvBattleV1ChoiceTimer")
        arena=d.locator(".rpsArena")
        body=d.locator(".mvBattleV1Body")
        await expect(clock).to_be_visible(timeout=7000)
        await page.wait_for_function("qaApprovedAudio.names().join(',')==='normal'&&qaApprovedAudio.verified('normal')&&Math.abs(qaApprovedAudio.level('normal')-.345)<.03")
        await page.wait_for_function("""()=>Array.from(document.querySelectorAll('.rpsArena .rpsCard img')).length===2 &&
          Array.from(document.querySelectorAll('.rpsArena .rpsCard img')).every(i=>i.complete&&i.naturalWidth>0)""")
        async def hp():
            return await d.locator(".mvBattleV1Panel .rpsHp").evaluate_all("els=>els.map(e=>[Number(e.getAttribute('aria-valuenow')),Number(e.getAttribute('aria-valuemax'))])")
        async def choose(hand,shot=None):
            await expect(clock).to_be_visible()
            await expect(d.locator('.soloCpuHand[data-revealed=true]')).to_have_count(0)
            before=await hp()
            await d.locator('[data-hand="'+hand+'"]').evaluate("e=>e.click()")
            await expect(arena).to_have_attribute('data-impact-stage','reveal')
            await expect(clock).to_have_count(0)
            await expect(d.locator('.soloCpuHand[data-cpu-option=paper][data-revealed=true]')).to_have_count(1)
            assert await hp()==before,'visible HP must wait for contact'
            expected_before='crisis' if any(0<v/m<=.30 for v,m in before) else 'normal'
            assert await page.evaluate("name=>qaApprovedAudio.names().join(',')===name",expected_before),'music switched before contact'
            await expect(arena).to_have_attribute('data-impact-stage','lunge',timeout=1500)
            await expect(arena).to_have_attribute('data-impact-stage','contact',timeout=2000)
            after=await hp()
            expected_after='' if any(v<=0 for v,m in after) else 'crisis' if any(0<v/m<=.30 for v,m in after) else 'normal'
            await page.wait_for_function("name=>qaApprovedAudio.names().join(',')===name",arg=expected_after,timeout=1800)
            if expected_after:await page.wait_for_function('name=>qaApprovedAudio.verified(name)',arg=expected_after)
            loser=0 if hand=='rock' else 1
            special=await arena.get_attribute('data-special')=='true'
            assert after[loser][0]<before[loser][0],(before,after)
            if special:assert after[1-loser][0]>=before[1-loser][0],(before,after)
            else:assert after[1-loser][0]==before[1-loser][0],(before,after)
            if shot=='decisive-special-contact.png':assert special,'the final special must really fire'
            if shot:await page.screenshot(path=str(OUT/shot),animations="allow",scale="css")
            if after[loser][0]>0:await expect(clock).to_be_visible(timeout=3500)
            else:await expect(d.locator('.rpsResult')).to_be_visible(timeout=3500)
            return after
        # Four real manual turns establish an even contest. Never write HP/gauge
        # or bypass the production engine.
        for hand in ['rock','scissors','rock','scissors']:await choose(hand)
        before=await hp()
        assert all(0<v<maximum for v,maximum in before),before
        assert await page.evaluate("qaApprovedAudio.names().join(',')==='normal'")
        cdp=await page.context.new_cdp_session(page)
        frames=[];recording=True;start=monotonic()
        async def frame_event(event):
            elapsed=monotonic()-start
            if recording:frames.append((elapsed,b64decode(event['data'])))
            try:await cdp.send("Page.screencastFrameAck",{"sessionId":event["sessionId"]})
            except Exception:pass
        cdp.on("Page.screencastFrame",frame_event)
        audio_started=await page.evaluate("()=>window.qaArcadeAudio.start()")
        start=monotonic()
        await cdp.send("Page.startScreencast",{"format":"jpeg","quality":85,"maxWidth":428,"maxHeight":926,"everyNthFrame":1})
        await asyncio.sleep(.16)
        await choose('rock',shot='player-hit-contact.png')
        await asyncio.sleep(.08)
        close_hp=await choose('scissors',shot='player-win-contact.png')
        assert all(0<v/maximum<=.35 for v,maximum in close_hp),close_hp
        assert any(0<v/maximum<=.30 for v,maximum in close_hp),close_hp
        await page.wait_for_function("qaApprovedAudio.names().join(',')==='crisis'&&qaApprovedAudio.verified('crisis')&&Math.abs(qaApprovedAudio.level('crisis')-.345)<.03")
        await expect(body).to_have_attribute("data-stakes","clash")
        await expect(d.locator(".mvBattleV1Panel[data-health=critical]")).to_have_count(2)
        # Keep the actual ten-second round open until the 3s warning.
        await expect(clock).to_have_attribute("data-seconds","3",timeout=8500)
        await expect(body).to_have_attribute("data-clock-pressure","urgent")
        await expect(d.locator('.soloCpuHand[data-revealed=true]')).to_have_count(0)
        await page.screenshot(path=str(OUT/"close-duel-three-seconds.png"),animations="allow",scale="css")
        await asyncio.sleep(.30)
        await expect(d.locator('.rpsSkill')).to_be_enabled()
        await d.locator('.rpsSkill').evaluate("e=>e.click()")
        assert 1<=int(await clock.get_attribute("data-seconds"))<=3
        end_hp=await choose('scissors',shot='decisive-special-contact.png')
        assert end_hp[1][0]<close_hp[1][0],(close_hp,end_hp)
        await asyncio.sleep(.42)
        assert await page.evaluate("qaApprovedAudio.clean()&&qaApprovedAudio.verified('normal')&&qaApprovedAudio.verified('crisis')"), 'approved exact audio graph or exclusive routing failed'
        duration=monotonic()-start
        recording=False;await cdp.send("Page.stopScreencast")
        audio=await page.evaluate("async()=>await window.qaArcadeAudio.stop()") if audio_started else None
        pairs=sorted(frames,key=lambda item:item[0])
        assert len(pairs)>50,len(pairs)
        assert 12<duration<23,duration
        print(f"Close duel fixture: before={before}, both low={close_hp}, final={end_hp}; real elapsed {duration:.2f}s, {len(pairs)} compositor frames")
        await browser.close()
    timeline=scratch/"frames.txt";paths=[]
    for i,(time,data) in enumerate(pairs):
        path=scratch/f"frame-{i:04}.jpg";path.write_bytes(data);paths.append(path)
    with timeline.open("w") as f:
        for i,(timestamp,_) in enumerate(pairs):
            next_time=pairs[i+1][0] if i+1<len(pairs) else duration
            current=0 if i==0 else timestamp
            f.write(f"file '{paths[i]}'\nduration {max(.002,next_time-current):.6f}\n")
        f.write(f"file '{paths[-1]}'\n")
    audio_path=scratch/"original-audio.webm";audio_ok=False
    if audio:
        audio_path.write_bytes(b64decode(audio.split(",",1)[1]))
        if audio_path.stat().st_size>1000:
            probe=run(["ffmpeg","-hide_banner","-i",str(audio_path),"-af","volumedetect","-f","null","-"],capture_output=True,text=True)
            match=re.search(r"max_volume:\s*(-?\d+(?:\.\d+)?) dB",probe.stderr)
            audio_ok=bool(match and float(match[1])>-65)
    assert audio_ok,'Actual approved audio recording must be non-silent'
    output=OUT/"MUSHIVERSE_actual_close_duel.mp4"
    command=["ffmpeg","-loglevel","error","-y","-f","concat","-safe","0","-i",str(timeline)]
    if audio_ok:command+=["-i",str(audio_path),"-af","apad","-c:a","aac","-b:a","128k"]
    command+=["-vf","fps=25","-c:v","libx264","-preset","fast","-crf","22","-pix_fmt","yuv420p","-movflags","+faststart","-t",f"{duration:.3f}",str(output)]
    run(command,check=True)
    actual=float(run(["ffprobe","-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",str(output)],capture_output=True,text=True,check=True).stdout.strip())
    assert 12<actual<23,(actual,duration)
    (OUT/"turn-demo-audio.txt").write_text(f"Actual close duel, {actual:.2f}s, {len(pairs)} compositor frames. WebAudio: "+("verified non-silent" if audio_ok else "unavailable (silent video)")+"\n",encoding="utf-8")
    print(f"Actual browser close duel demo: {actual:.2f}s, {len(pairs)} compositor frames, close HP/3-second pressure+special, audio={'original engine verified non-silent' if audio_ok else 'unavailable'}")

with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server,TemporaryDirectory() as tmp:
    Thread(target=server.serve_forever,daemon=True).start()
    asyncio.run(capture(f"http://127.0.0.1:{server.server_port}",Path(tmp)))
