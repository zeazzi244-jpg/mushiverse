"""Full-motion, repeated battle lifecycle test. Browser emulation, NOT an iPhone
performance or visual-quality certification. All network is local fixture traffic.
"""
from datetime import datetime, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
import json
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

# Observe actual WebGL API calls, without replacing rendering or changing
# game state. Count explicit GPU allocations/deletions, not process memory.
AUDIT = """
(() => {
 const p=WebGLRenderingContext.prototype, contexts=new WeakMap(), records=[];
 const measure=Boolean(window.__qaPairMeasure);
 const state=gl=>{
  if(!gl.canvas.classList.contains('solo3dCanvas'))return null;
  if(!contexts.has(gl)){
   const s={buffers:new Map(), bound:new Map(), textures:new Set(), programs:new Set(),
    shaders:new Set(), frames:0, drawCalls:0, peakBytes:0, peakBuffers:0,
    data:new Map(), uniformNames:new WeakMap(), uniformValues:new Map(), position:null,
    maxClip:0,maxClipY:0,samples:0,modelRolls:{},pair:{},lastPair:null,projection:null,groundMin:Infinity};
   contexts.set(gl,s);records.push(s);
  }
  return contexts.get(gl);
 };
 function wrap(name,after){
  const orig=p[name];
  p[name]=function(...args){
   const result=orig.apply(this,args),s=state(this);
   if(s)after(s,args,result);
   return result;
  };
 }
 const countBytes=s=>[...s.buffers.values()].reduce((a,b)=>a+b,0);
 wrap('createBuffer',(s,a,o)=>{if(o){s.buffers.set(o,0);s.peakBuffers=Math.max(s.peakBuffers,s.buffers.size);}});
 wrap('bindBuffer',(s,[target,buffer])=>s.bound.set(target,buffer));
 wrap('bufferData',(s,[target,data])=>{
  const b=s.bound.get(target);if(s.buffers.has(b)){
   s.buffers.set(b,typeof data==='number'?data:data?.byteLength||0);
   if(measure&&data instanceof Float32Array)s.data.set(b,data);
   s.peakBytes=Math.max(s.peakBytes,countBytes(s));
  }});
 wrap('deleteBuffer',(s,[b])=>{
  s.buffers.delete(b);s.data.delete(b);for(const [target,value] of s.bound)if(value===b)s.bound.delete(target);
 });
 for(const [method,key] of [['Texture','textures'],['Program','programs'],['Shader','shaders']]){
  wrap('create'+method,(s,a,o)=>{if(o)s[key].add(o);});
  wrap('delete'+method,(s,[v])=>s[key].delete(v));
 }
 wrap('clear',s=>{s.frames++;if(measure)s.pair={};});
 // Parse the actual vertex shader's orthographic contract rather than
 // assuming a fixed camera. Fail explicitly if a future camera changes it.
 wrap('shaderSource',(s,[shader,source])=>{
  if(!measure||!source.includes('else gl_Position=vec4(world.x'))return;
  const match=source.match(/else gl_Position=vec4\(world\.x\*([\d.]+),\(world\.z\*([\d.]+)\+world\.y\*([\d.]+)-([\d.]+)\)\*([\d.]+)\*uAspect,/);
  if(match)s.projection=match.slice(1).map(Number);
 });
 wrap('drawArrays',s=>s.drawCalls++);
 // Observe submitted vertex data and the actual model-space shader uniforms.
 // Do not count shadow geometry or use a nominal centre/radius as silhouette.
 wrap('getUniformLocation',(s,a,o)=>{if(measure&&o)s.uniformNames.set(o,a[1]);});
 wrap('uniform1f',(s,[o,v])=>{if(measure&&s.uniformNames.has(o))s.uniformValues.set(s.uniformNames.get(o),v);});
 wrap('uniform3f',(s,[o,x,y,z])=>{if(measure&&s.uniformNames.has(o))s.uniformValues.set(s.uniformNames.get(o),[x,y,z]);});
 // aPosition is the first vertex attribute defined by the production shader.
 wrap('getAttribLocation',(s,a,o)=>{if(measure&&a[1]==='aPosition')s.positionIndex=o;});
 wrap('vertexAttribPointer',(s,[idx,size,type,normalized,stride,offset])=>{
  if(measure&&idx===s.positionIndex)s.position={buffer:s.bound.get(34962),stride:stride/4,offset:offset/4};
 });
 wrap('drawElements',s=>{
  s.drawCalls++;
  if(!measure||s.uniformValues.get('uShadow')!==0||!s.position)return;
  const {buffer,stride,offset}=s.position,d=s.data.get(buffer),u=s.uniformValues;
  if(!d||!stride||!u.has('uOrigin')||!u.has('uRoll'))return;
  const face=u.get('uFacing'),scale=u.get('uScale'),origin=u.get('uOrigin'),
   yaw=u.get('uYaw'),roll=u.get('uRoll'),tilt=u.get('uTilt'),
   cy=Math.cos(yaw),sy=Math.sin(yaw),cr=Math.cos(roll),sr=Math.sin(roll),ct=Math.cos(tilt),st=Math.sin(tilt);
  if(!s.projection)return;
  const [sx,cz,cyCam,groundOffset,syCam]=s.projection,aspect=u.get('uAspect');
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,minZ=Infinity,maxZ=-Infinity;
  let centralZ=0,centralN=0,longMin=Infinity,longMax=-Infinity;
  // The longitudinal central half of the mesh is a proxy for trunk mass,
  // not an exact segmentation of anatomical chest/abdomen.
  for(let i=offset;i+2<d.length;i+=stride){longMin=Math.min(longMin,d[i+1]);longMax=Math.max(longMax,d[i+1]);}
  const longMid=(longMin+longMax)/2,longSpan=longMax-longMin;
  for(let i=offset;i+2<d.length;i+=stride){
   const x=cy*face*d[i+1]+sy*face*d[i],y=sy*face*d[i+1]-cy*face*d[i],z=sr*y+cr*d[i+2];
   const wx=origin[0]+scale*(ct*x+st*z),wy=origin[1]+scale*(cr*y-sr*d[i+2]),wz=origin[2]+scale*(-st*x+ct*z);
   const px=wx*sx,py=(wz*cz+wy*cyCam-groundOffset)*syCam*aspect;
   minX=Math.min(minX,px);maxX=Math.max(maxX,px);minY=Math.min(minY,py);maxY=Math.max(maxY,py);
   minZ=Math.min(minZ,wz);maxZ=Math.max(maxZ,wz);
   if(Math.abs(d[i+1]-longMid)<longSpan*.25){centralZ+=wz;centralN++;}
  }
  const greatest=Math.max(Math.abs(minX),Math.abs(maxX)),greatestY=Math.max(Math.abs(minY),Math.abs(maxY));
  s.maxClip=Math.max(s.maxClip,greatest);s.maxClipY=Math.max(s.maxClipY,greatestY);
  s.groundMin=Math.min(s.groundMin,minZ);s.samples++;s.modelRolls[face]=roll;
  s.pair[face]={minX,maxX,minY,maxY,minZ,maxZ,trunkMeanZ:centralZ/Math.max(1,centralN),
   roll,tilt,scale,physicalLength:longSpan*scale};
  if(s.pair[1]&&s.pair[-1]){
   const left=s.pair[1],right=s.pair[-1];
   const pairMin=Math.min(left.minX,right.minX),pairMax=Math.max(left.maxX,right.maxX);
   const bottom=Math.min(left.minY,right.minY),top=Math.max(left.maxY,right.maxY);
   s.lastPair={left,right,screenWidth:(pairMax-pairMin)/2,screenHeight:(top-bottom)/2,
    leftWidth:(left.maxX-left.minX)/2,rightWidth:(right.maxX-right.minX)/2,
    gap:(right.minX-left.maxX)/2,leftMargin:(pairMin+1)/2,rightMargin:(1-pairMax)/2,
    bottomMargin:(bottom+1)/2,topMargin:(1-top)/2,aspect,projection:s.projection};
  }
 });
 window.__qaAudit=()=>records.map(s=>({frames:s.frames,drawCalls:s.drawCalls,
   bytes:countBytes(s),peakBytes:s.peakBytes,buffers:s.buffers.size,
   peakBuffers:s.peakBuffers,textures:s.textures.size,programs:s.programs.size,
   shaders:s.shaders.size,maxClip:s.maxClip,maxClipY:s.maxClipY,groundMin:s.groundMin,lastPair:s.lastPair,samples:s.samples,modelRolls:s.modelRolls}));
})();
"""

SDK = """window.supabase={createClient(){const user={id:'qa-motion-fixture',email:'fixture@example.invalid'},session={user,access_token:'fixture-only'};
return {auth:{onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},async getSession(){return {data:{session},error:null}},async getUser(){return {data:{user},error:null}}},functions:{async invoke(){return {error:'fixture offline'}}},async rpc(){return {data:[],error:null}}};}};"""

def impact_ms(page,player,cpu,skill):
    # Use the exact release-bundle rule, preserving the general 480/720ms
    # timings while applying the authored pilots' rendering-only extension.
    duration=page.evaluate("""async ([p,c,skill])=>{
      const m=await import('/js/solo-3d-motion.mjs');
      const b=await import('/js/battle-motion.js');
      const event={outcome:1,skillUsed:skill};
      return m.pilotImpactDuration({name:p},{name:c},event)??(skill?b.SPECIAL_IMPACT_MS:b.IMPACT_MS);
    }""",[player,cpu,skill])
    assert duration in (480,720,860,1200),duration
    return duration

def run(page,url):
    page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
    page.route("**/assets/vendor/supabase/supabase.js",lambda r:r.fulfill(content_type="application/javascript",body=SDK))
    page.add_init_script(AUDIT)
    page.add_init_script("""localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-battle-mute','true');localStorage.setItem('mushiverse-screen-ambience','false');""")
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url,wait_until="domcontentloaded")
    page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function'&&window.user?.id==='qa-motion-fixture'")
    # Actual navigation's owned-card reader, no server assets. .99 commits paper.
    page.evaluate("""()=>{Math.random=()=>.99;localStorage.setItem('mushiverse-v77-game:user:qa-motion-fixture',JSON.stringify({coins:70,cards:[{name:'神威クワガタ',rarity:'SSR'}]}));}""")
    page.clock.install()
    page.locator('#mvBattleNav').tap()
    d=page.locator('.mvBattleV1Dialog')
    expect(d).to_be_visible()
    d.locator('[data-tutorial-skip="true"]').tap()
    d.locator('.soloRosterRow').filter(has_text="神威クワガタ").tap()
    expect(d.locator('.solo3dChoice[data-mode="3d"]')).to_have_attribute('aria-pressed','true')
    assert page.evaluate("!matchMedia('(prefers-reduced-motion: reduce)').matches&&!document.body.classList.contains('forceReduce')"),"full motion required"
    page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
    d.locator('.rpsPrimary').evaluate('e=>e.click()')
    expect(d.locator('.soloIntro')).to_have_text('READY')
    page.clock.run_for(3000)
    arena=d.locator('.rpsArena')
    state=d.locator('.mvBattleV1Body')
    def phase(value): expect(state).to_have_attribute('data-phase',value)
    def audit(): return page.evaluate('window.__qaAudit()')
    def stats(): return audit()[-1]
    def get_hp(): return int(d.locator('.mvBattleV1Panel[data-side="cpu"] .rpsHp').get_attribute('aria-valuenow'))
    def wallet(): return page.evaluate("JSON.parse(localStorage.getItem('mushiverse-v77-game:user:qa-motion-fixture'))")
    def closed(s): return s['bytes']==0 and all(s[k]==0 for k in ('buffers','textures','programs','shaders'))
    def playing():
        phase('play')
        expect(arena).to_have_attribute('data-renderer','webgl')
        expect(arena.locator('.solo3dCanvas')).to_have_count(1)
        expect(arena.locator('.rpsCard img')).to_have_count(0)
        expect(d.locator('.soloCpuHand[data-revealed="true"]')).to_have_count(0)
    def bounds(s):
        # Eight meshes, each can have two buffers, plus shadow; shadow is
        # 97*40 bytes or less. Stage limit is 4 MiB vertex+index payload.
        assert s['peakBytes']<=4*1024*1024+4096,s
        assert s['peakBuffers']<=17 and s['buffers']<=17,s
        assert s['textures']<=3 and s['programs']==1 and s['shaders']==0,s
    NORMAL=impact_ms(page,'神威クワガタ','',False)
    SPECIAL=impact_ms(page,'神威クワガタ','',True)
    assert (NORMAL,SPECIAL)==(860,1200),(NORMAL,SPECIAL)
    assert impact_ms(page,'generic','generic',False)==480
    assert impact_ms(page,'generic','generic',True)==720
    initial=wallet()
    specials=0
    for match in range(3):
        playing()
        assert len(audit())==match+1,audit()
        assert all(closed(s) for s in audit()[:-1]),audit()
        # Idle pulse is finite, not a perpetual RAF.
        page.clock.run_for(800)
        settled=stats()['frames']
        page.clock.run_for(600)
        assert stats()['frames']==settled,stats()
        for turn in range(12):
            if d.locator('.rpsResult').count(): break
            playing()
            before=get_hp()
            ready=d.locator('.rpsSkill').is_enabled()
            if ready:
                d.locator('.rpsSkill').evaluate('e=>e.click()')
            d.locator('[data-hand="scissors"]').evaluate('e=>e.click()')
            phase('impact')  # no wait for the 10-second timer after selection
            expect(d.locator('#mvBattleV1ChoiceTimer')).to_have_count(0)
            expect(d.locator('.soloCpuHand[data-revealed="true"]')).to_have_count(1)
            expect(d.locator('.soloCpuHand[data-cpu-option="paper"][data-revealed="true"]')).to_have_count(1)
            # CPU hand is deterministic fixture only, and HP settled exactly once.
            after=get_hp();assert 0<=after<before,(before,after)
            special=arena.get_attribute('data-kind')=='special'
            if ready:
                assert special,"armed skill must execute on the winning round"
                expect(arena.locator('.rpsSpecialBanner')).to_be_visible()
                specials+=1
            before_frames=stats()['frames']
            page.clock.run_for(100)
            assert stats()['frames']>=before_frames+1,"actual full-motion frame rendering did not advance"
            duration=SPECIAL if special else NORMAL
            # Interruption during the first active strike, not merely countdown.
            if match==0 and turn==0:
                page.evaluate("""()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));}""")
                hidden_frames=stats()['frames']
                page.clock.run_for(1500)
                assert stats()['frames']==hidden_frames,stats()
                phase('impact');assert get_hp()==after
                page.evaluate("""()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'));}""")
                phase('impact');assert get_hp()==after
                resume_frames=stats()['frames']
                page.clock.run_for(100)
                assert stats()['frames']>resume_frames,"actual motion did not resume"
                page.clock.run_for(duration-200+20)
            else:
                page.clock.run_for(duration-100+20)
            bounds(stats())
        phase('result')
        expect(d.locator('.rpsResult')).to_have_attribute('data-verdict','win')
        assert get_hp()==0
        expected=70+3*(match+1)
        assert wallet()['coins']==expected,(wallet(),expected)
        assert wallet()['cards']==initial['cards'],"owned cards changed during fixture battle"
        result_frames=stats()['frames']
        page.clock.run_for(600)
        assert stats()['frames']==result_frames,"finished battle rendered continuously"
        if match<2:
            d.locator('.rpsResult .rpsPrimary').evaluate('e=>e.click()')
            expect(d.locator('.soloIntro')).to_have_text('READY')
            page.clock.run_for(3000)
    assert specials>=3,("expected a real special in each win",specials)
    # Resume virtual clock BEFORE the actual touch, so Chromium schedules
    # its native close event under a running clock, then inspect explicit cleanup.
    page.clock.resume()
    page.evaluate("()=>{window.__qaCloseEvents=0;document.querySelector('.mvBattleV1Dialog').addEventListener('close',()=>window.__qaCloseEvents++);}")
    d.locator('.mvBattleV1Top button').last.tap()
    expect(d).not_to_be_visible()
    try:
        page.wait_for_function("window.__qaAudit().every(s=>s.bytes===0&&s.buffers===0&&s.textures===0&&s.programs===0&&s.shaders===0)",timeout=5000)
    except Exception:
        print("Close diagnostic",page.evaluate("({closeEvents:window.__qaCloseEvents,open:document.querySelector('.mvBattleV1Dialog')?.open,hidden:document.hidden,audit:window.__qaAudit()})"))
        raise
    assert all(closed(s) for s in audit()),audit()
    counts=[s['frames'] for s in audit()]
    page.wait_for_timeout(700)
    assert [s['frames'] for s in audit()]==counts,"stale RAF after dialog close"
    assert wallet()['coins']==79 and wallet()['cards']==initial['cards']
    assert not errors,errors
    print("Full-motion actual UI: 3 consecutive wins, special attacks",specials,
          "mid-impact background/resume, 3 contexts released, max payload",
          max(s['peakBytes'] for s in audit()),"bytes (WebGL allocation proxy; not iPhone memory)")


CAPTURES=Path('test-artifacts/solo3d-pilot-motion')
CAPTURES.mkdir(parents=True,exist_ok=True)

def capture_pilot_pair(page,url,reverse=False):
    """Actual game dialog with authored pair selected, both orientations.
    This uses the game's real battle dialog with a fixed local fixture pair;
    it is not a new camera mode nor a proof of installation on iPhone.
    """
    page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(url+"/") else r.abort())
    page.route("**/assets/vendor/supabase/supabase.js",lambda r:r.fulfill(content_type="application/javascript",body=SDK))
    page.add_init_script('window.__qaPairMeasure=true;'+AUDIT)
    page.add_init_script("localStorage.setItem('mushiverse-language-v1','ja');localStorage.setItem('mushiverse-battle-mute','true');localStorage.setItem('mushiverse-screen-ambience','false');")
    page.goto(url,wait_until='domcontentloaded')
    page.wait_for_function("typeof window.mushiverseOpenBattlePreview==='function'&&window.user?.id==='qa-motion-fixture'")
    p,c=("嵐峰角ヴォルネ","神威クワガタ") if reverse else ("神威クワガタ","嵐峰角ヴォルネ")
    label='reverse' if reverse else 'forward'
    page.evaluate("""([p,c])=>{Math.random=()=>.99;const card=name=>({name,rarity:'SSR',stats:[6,6,6],copies:1});window.mushiverseOpenBattlePreview([card(p)],{opponents:[card(c)],locale:()=> 'ja',music:false,stillOwned:()=>true});}""",[p,c])
    d=page.locator('.mvBattleV1Dialog')
    expect(d).to_be_visible();d.locator('[data-tutorial-skip="true"]').tap();d.locator('.soloRosterRow').first.tap()
    expect(d.locator('.solo3dChoice[data-mode="3d"]')).to_have_attribute('aria-pressed','true')
    page.clock.install()
    page.clock.pause_at(datetime.fromtimestamp((page.evaluate('Date.now()')+1000)/1000,timezone.utc))
    d.locator('.rpsPrimary').evaluate('e=>e.click()');page.clock.run_for(3000)
    arena=d.locator('.rpsArena')
    state=d.locator('.mvBattleV1Body')
    expect(arena).to_have_attribute('data-renderer','webgl')
    expect(arena.locator('.rpsCard img')).to_have_count(0)
    expect(d.locator('.mvBattleV1Panel[data-side="player"]')).to_contain_text(p)
    expect(d.locator('.mvBattleV1Panel[data-side="cpu"]')).to_contain_text(c)
    checkpoints={}
    def measure(stage):
        record=page.evaluate("window.__qaAudit().at(-1)")
        pair=record['lastPair']
        assert pair and pair['projection'],("unable to measure live shader projection",record)
        rect=arena.locator('.solo3dCanvas').evaluate('''e=>{const b=e.getBoundingClientRect(),fit=getComputedStyle(e).objectFit,a=e.width/e.height;let w=b.width,h=b.height;if(fit==='contain'){w=Math.min(w,h*a);h=w/a;}return {width:w,height:h,x:b.x+(b.width-w)/2,y:b.y+(b.height-h)/2,fit};}''')
        assert rect and rect['width']>0 and rect['height']>0,rect
        pair['cssCanvas']=rect
        pair['gapCssPx']=pair['gap']*rect['width']
        pair['widthCssPx']=pair['screenWidth']*rect['width']
        pair['heightCssPx']=pair['screenHeight']*rect['height']
        checkpoints[stage]=pair
        print("Composition",label,stage,json.dumps(pair,ensure_ascii=False))
    page.clock.run_for(800)
    measure('idle')
    page.screenshot(path=str(CAPTURES/f'{label}-idle.png'))
    captured_special=False
    for turn in range(12):
        if d.locator('.rpsResult').count(): break
        expect(state).to_have_attribute('data-phase','play')
        skill=d.locator('.rpsSkill').is_enabled()
        if skill:d.locator('.rpsSkill').evaluate('e=>e.click()')
        d.locator('[data-hand="scissors"]').evaluate('e=>e.click()')
        expect(state).to_have_attribute('data-phase','impact')
        expect(arena).to_have_attribute('data-renderer','webgl')
        before=page.evaluate("window.__qaAudit().at(-1).frames")
        duration=impact_ms(page,p,c,skill)
        assert duration==(1200 if skill else 860),duration
        captures=turn==0 or skill and not captured_special
        if captures:
            kind='special' if skill else 'normal'
            cursor=0
            for phase,when in [('windup',int(duration*.18)),('contact',int(duration*.42)),('recoil',int(duration*.71))]:
                page.clock.run_for(when-cursor);cursor=when
                expect(state).to_have_attribute('data-phase','impact')
                measure(f'{kind}-{phase}')
                page.screenshot(path=str(CAPTURES/f'{label}-{kind}-{phase}.png'))
            page.clock.run_for(duration-cursor+20)
            captured_special|=skill
        else:
            page.clock.run_for(duration+20)
        assert page.evaluate("window.__qaAudit().at(-1).frames")>before
    expect(d.locator('.rpsResult')).to_have_attribute('data-verdict','win')
    assert captured_special,"must exercise the named pilot special motion"
    measure('ko')
    page.screenshot(path=str(CAPTURES/f'{label}-ko.png'))
    visual=page.evaluate("window.__qaAudit().at(-1)")
    # Track presentation quality as measurable evidence, not automatic
    # 'naturalness' approval. Occupancy and gap thresholds remain advisory
    # until reviewed against the user's actual device and preferred layout.
    idle,ko=checkpoints['idle'],checkpoints['ko']
    report={'label':label,'player':p,'cpu':c,'checkpoints':checkpoints,
            'maxHorizontalClip':visual['maxClip'],'maxVerticalClip':visual['maxClipY'],
            'minWorldGround':visual['groundMin'],
            'idlePhysicalLengthRatio':idle['left']['physicalLength']/idle['right']['physicalLength'],
            'koTrunkHeightRatio':ko['right']['trunkMeanZ']/max(.001,idle['right']['trunkMeanZ'])}
    (CAPTURES/f'{label}-composition.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    assert visual['maxClipY']<=1.001,("vertically clipped model",visual)
    assert visual['groundMin']>=-.005,("mesh penetrated soil",visual)
    for stage in ('idle','ko'):
        assert all(-.005<=checkpoints[stage][side]['minZ']<=.025 for side in ('left','right')),("idle/KO support not near soil",stage,checkpoints[stage])
    assert idle['gap']>=-.01,("idle pair intersecting in projected horizontal span",idle)
    assert all(.04<idle[side+'Width']<.64 for side in ('left','right')),("model scale outside usable range",idle)
    assert visual['samples']>20,("no actual authored draw measurements",visual)
    assert visual['maxClip']<=.941,("actual drawn model crosses 3% stage safe margin",visual)
    # Both orientations are tried; right defeated model must be lying on its
    # side rather than merely towering at a steep pitch.
    assert 1.30<=visual['modelRolls'].get('-1',0)<=1.58,("KO defender missing side roll",visual)
    assert abs(visual['modelRolls'].get('1',99))<.05,("winner should remain upright",visual)
    print("Actual rendered vertex safe margin",label,visual['maxClip'],"samples",visual['samples'],"KO roll",visual['modelRolls'])
    page.clock.resume()
    d.locator('.mvBattleV1Top button').last.tap()
    page.wait_for_function("window.__qaAudit().every(s=>s.bytes===0&&s.buffers===0&&s.textures===0&&s.programs===0)",timeout=5000)
    print("Pilot pair capture",label,"idle/windup/contact/recoil/special/KO; both authored beetles visible in actual dialog")

with ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory="www")) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{server.server_port}"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        page=browser.new_page(viewport={"width":428,"height":926},device_scale_factor=1,is_mobile=True,has_touch=True,reduced_motion="no-preference")
        try:
            # Preserve diagnostic results for each independent path even if
            # a different path fails; still fail CI if any path does not pass.
            failures=[]
            try: run(page,url)
            except Exception as exc:
                import traceback
                traceback.print_exc();failures.append(('rematches',str(exc)))
            finally: page.close()
            for reverse in [False,True]:
                pair=browser.new_page(viewport={"width":428,"height":926},device_scale_factor=2,is_mobile=True,has_touch=True,reduced_motion='no-preference')
                try: capture_pilot_pair(pair,url,reverse)
                except Exception as exc:
                    import traceback
                    traceback.print_exc();failures.append(('reverse' if reverse else 'forward',str(exc)))
                finally: pair.close()
            assert not failures,failures
        finally: browser.close()
