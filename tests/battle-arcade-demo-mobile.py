"""Record the actual original card-battle sequence and WebAudio graph, offline.
Browser fixture only: two normal wins seed the gauge, then real normal + special
are captured without advancing the page clock or altering battle rules."""
from base64 import b64decode
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from threading import Thread
from time import monotonic,sleep
import re
from playwright.sync_api import sync_playwright,expect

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
with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw,TemporaryDirectory() as tmp:
        scratch=Path(tmp)
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
        page=browser.new_page(viewport={"width":428,"height":926},device_scale_factor=1,is_mobile=True,has_touch=True,reduced_motion="no-preference")
        page.route("**/*",lambda route: route.continue_() if route.request.url.startswith(url+"/") else route.abort())
        locale="ja" if environ.get("RARITY_CAPTURE_LOCALE","ja")=="ja" else "en"
        page.add_init_script(f"localStorage.setItem('mushiverse-language-v1','{locale}');localStorage.setItem('mushiverse-solo-tutorial-v1:user:arcade-demo','done');localStorage.setItem('mushiverse-battle-mute','false');localStorage.setItem('mushiverse-battle-volume','0.75');localStorage.setItem('mushiverse-screen-ambience','false');")
        page.add_init_script(AUDIO_TAP)
        page.goto(url,wait_until="domcontentloaded")
        page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function' && window.mushiverseGachaCatalogue?.length>100")
        page.evaluate("""()=>{
          window.user={id:'arcade-demo'};
          const [name,rarity]=window.mushiverseGachaCatalogue.find(c=>c[1]==='SSR');
          localStorage.setItem('mushiverse-v77-game:user:arcade-demo',JSON.stringify({coins:70,cards:[{name,rarity}]}));
          Math.random=()=>.99;
        }""")
        page.locator("#mvBattleNav").tap()
        d=page.locator(".mvBattleV1Dialog");expect(d).to_be_visible()
        d.locator(".soloRosterRow[data-rarity=SSR]").first.tap()
        d.locator(".rpsPrimary").tap()
        expect(d.locator("#mvBattleV1ChoiceTimer")).to_be_visible(timeout=7000)
        page.wait_for_function("""()=>Array.from(document.querySelectorAll('.rpsArena .rpsCard img')).length===2 &&
          Array.from(document.querySelectorAll('.rpsArena .rpsCard img')).every(i=>i.complete&&i.naturalWidth>0)""")
        for _ in range(2):
            # Genuine manual wins; no forced gauge, stat or HP mutation.
            d.locator('[data-hand="scissors"]').tap()
            expect(d.locator('.rpsArena')).to_have_attribute('data-impact-stage','reveal')
            expect(d.locator('.soloCpuHand[data-cpu-option=paper][data-revealed=true]')).to_have_count(1)
            expect(d.locator('#mvBattleV1ChoiceTimer')).to_be_visible(timeout=3000)
        expect(d.locator('.rpsSkill')).to_contain_text("68")
        audio_started=page.evaluate("()=>window.qaArcadeAudio.start()")
        start=monotonic()
        actions=[(.45,'normal'),(2.20,'arm'),(2.47,'special')]
        seen=set();frames=[];frame_times=[];index=0
        while monotonic()-start<7.0:
            elapsed=monotonic()-start
            while actions and elapsed>=actions[0][0]:
                _,action=actions.pop(0)
                if action=='arm':
                    expect(d.locator('.rpsSkill')).to_be_enabled(timeout=1000)
                    d.locator('.rpsSkill').evaluate('e=>e.click()')
                else:
                    expect(d.locator('[data-hand="scissors"]')).to_be_enabled(timeout=1000)
                    d.locator('[data-hand="scissors"]').evaluate('e=>e.click()')
            frame=scratch/f"frame-{index:04}.png"
            frame_times.append(monotonic()-start)
            page.screenshot(path=str(frame),animations="allow",scale="css")
            frames.append(frame);index+=1
            beat=d.locator('.rpsArena').get_attribute('data-impact-stage') if d.locator('.rpsArena').count() else None
            if beat:
                special=d.locator('.rpsArena').get_attribute('data-special')=='true'
                tag=('special' if special else 'normal',beat)
                if tag not in seen:
                    seen.add(tag)
                    if beat=='contact':page.screenshot(path=str(OUT/(tag[0]+'-contact.png')),animations="allow",scale="css")
            sleep(max(0,.050-(monotonic()-start-frame_times[-1])))
        final_duration=monotonic()-start
        audio=page.evaluate("async()=>await window.qaArcadeAudio.stop()") if audio_started else None
        for kind in ['normal','special']:
            assert all((kind,stage) in seen for stage in ['reveal','lunge','contact']),(kind,seen)
        assert len(frames)>45,len(frames)
        browser.close()
        timeline=scratch/"frames.txt"
        with timeline.open("w") as f:
            for i,path in enumerate(frames):
                next_time=frame_times[i+1] if i+1<len(frame_times) else final_duration
                f.write(f"file '{path}'\nduration {max(.012,next_time-frame_times[i]):.6f}\n")
            f.write(f"file '{frames[-1]}'\n")
        audio_path=scratch/"original-audio.webm"
        audio_ok=False
        if audio:
            audio_path.write_bytes(b64decode(audio.split(",",1)[1]))
            if audio_path.stat().st_size>1000:
                probe=run(["ffmpeg","-hide_banner","-i",str(audio_path),"-af","volumedetect","-f","null","-"],capture_output=True,text=True)
                match=re.search(r"max_volume:\s*(-?\d+(?:\.\d+)?) dB",probe.stderr)
                audio_ok=bool(match and float(match[1])>-65)
        command=["ffmpeg","-loglevel","error","-y","-f","concat","-safe","0","-i",str(timeline)]
        if audio_ok:command+=["-i",str(audio_path),"-c:a","aac","-b:a","128k","-shortest"]
        command+=["-vf","fps=20","-c:v","libx264","-preset","fast","-crf","23","-pix_fmt","yuv420p","-movflags","+faststart","-t","7",str(OUT/"MUSHIVERSE_actual_card_turn.mp4")]
        run(command,check=True)
        (OUT/"turn-demo-audio.txt").write_text("Actual battle WebAudio capture: "+("verified non-silent" if audio_ok else "unavailable (silent video)")+"\n",encoding="utf-8")
        print(f"Actual browser turn demo: {len(frames)} frames; normal and special reveal/lunge/contact captured; audio={'original engine verified non-silent' if audio_ok else 'unavailable'}")
