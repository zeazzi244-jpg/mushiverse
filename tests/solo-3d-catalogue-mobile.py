"""Render all 400 shipped catalogue identities using the production WebGL scene.
Only a fixture/offline browser is used. ALBA SERAPH is rendered separately as
an assist, never added to the 400 ordinary combat identities.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
import json

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

out=Path('test-artifacts/solo3d');out.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':428,'height':926},is_mobile=True,has_touch=True,reduced_motion='reduce')
        page.route('**/*',lambda r:r.continue_() if r.request.url.startswith(url+'/') else r.abort())
        page.add_init_script("localStorage.setItem('mushiverse-battle-mute','true');localStorage.setItem('mushiverse-screen-ambience','false');")
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function('window.mushiverseGachaCatalogue?.length===400')
        result=page.evaluate('''async()=>{
          const {createSolo3dStage,resolveSoloModelCard,soloModelScale,STAGE_GPU_MESH_BYTES,STAGE_MESH_LIMIT}=await import('/js/solo-3d-stage.mjs');
          const {modelFamily}=await import('/js/solo-insect-geometry.mjs');
          const {createSoloSoftwareStage,SOFTWARE_SPRITE_LIMIT}=await import('/js/solo-3d-software.mjs');
          const {createSoloBattle,resolveSoloRound}=await import('/js/solo-battle.mjs');
          const cards=window.mushiverseGachaCatalogue.map(([id,rarity])=>resolveSoloModelCard({id,rarity}));
          const ids=new Set(cards.map(c=>c.catalogueId));
          if(cards.length!==400||ids.size!==400||ids.has(undefined))throw Error('catalogue ID mismatch');
          const original=WebGLRenderingContext.prototype.drawArrays;
          let sample=[],activePair=null;
          WebGLRenderingContext.prototype.drawArrays=function(...args){
            const ret=original.apply(this,args);
            if(this.canvas.classList.contains('solo3dCanvas')&&args[2]>96&&activePair){
              // Read after each model draw; shadows are translucent, models opaque.
              const w=this.drawingBufferWidth,h=this.drawingBufferHeight,b=new Uint8Array(w*h*4);this.readPixels(0,0,w,h,this.RGBA,this.UNSIGNED_BYTE,b);
              let left=0,right=0;for(let i=3;i<b.length;i+=4)if(b[i]>=250){const x=((i-3)/4)%w;if(x<w/2)left++;else right++;}
              sample.push([left,right]);
            }
            return ret;
          };
          const report=[];let peakBytes=0,peakMeshes=0,softwareCount=0,peakSprites=0;
          const measure=stage=>{const m=stage.metrics();peakBytes=Math.max(peakBytes,m.peakMeshBytes);peakMeshes=Math.max(peakMeshes,m.meshCount);if(m.peakMeshBytes>STAGE_GPU_MESH_BYTES||m.meshCount>STAGE_MESH_LIMIT)throw Error('GPU budget exceeded');};
          try{
            for(let i=0;i<cards.length;i+=2){
              const [a,b]=cards.slice(i,i+2);sample=[];activePair=[a.catalogueId,b.catalogueId];
              const fight=createSoloBattle({...a,stats:[6,6,6],copies:1},{...b,stats:[6,6,6],copies:1});
              if(fight.player.length!==1||fight.cpu.length!==1||fight.player[0].id!==a.name||fight.cpu[0].id!==b.name)throw Error('combat identity mismatch '+activePair.join(','));
              const stage=createSolo3dStage({player:fight.player[0],cpu:fight.cpu[0],reducedMotion:true});
              if(!stage)throw Error('stage failed '+activePair.join(','));
              try{
                if(sample.length!==2||sample[0][0]<100||sample[1][1]-sample[0][1]<100)throw Error('invisible model '+activePair.join(',')+' '+JSON.stringify(sample));
                measure(stage);
                const settled=resolveSoloRound(fight,'rock','scissors');if(settled.turn!==1||settled.history.at(-1).outcome!==1)throw Error('combat did not settle');
                report.push({id:a.catalogueId,name:a.name,family:modelFamily(a),scale:soloModelScale(a),pixels:sample[0][0],side:'player'},{id:b.catalogueId,name:b.name,family:modelFamily(b),scale:soloModelScale(b),pixels:sample[1][1]-sample[0][1],side:'cpu'});
              }finally{stage.dispose();stage.canvas.remove();activePair=null;}
              // Same exact fighters and IDs in the software-projected mesh path (not card art).
              const cpuStage=createSoloSoftwareStage({player:fight.player[0],cpu:fight.cpu[0],reducedMotion:true});
              if(!cpuStage)throw Error('software stage failed '+a.catalogueId+','+b.catalogueId);
              try{
                const c=cpuStage.canvas,px=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let left=0,right=0;
                for(let z=3;z<px.length;z+=4)if(px[z]>=250){if(((z-3)/4)%c.width<c.width/2)left++;else right++;}
                if(Math.min(left,right)<100)throw Error('software model invisible '+a.catalogueId+','+b.catalogueId);
                const m=cpuStage.metrics();peakSprites=Math.max(peakSprites,m.peakSprites);if(m.spriteCount>SOFTWARE_SPRITE_LIMIT)throw Error('software budget exceeded');
                report.at(-2).softwarePixels=left;report.at(-1).softwarePixels=right;softwareCount+=2;
              }finally{cpuStage.dispose();}
              // Let the driver release the lost context before allocating another.
              await new Promise(r=>setTimeout(r,0));
            }
            sample=[];activePair=['assist'];
            const assist=createSolo3dStage({player:cards[0],cpu:cards[1],assist:{id:'アルバセラフ',rarity:'LR',species:'butterfly'},reducedMotion:true});
            if(!assist||sample.length!==3||sample[2][0]+sample[2][1]-sample[1][0]-sample[1][1]<30)throw Error('LR support did not visibly draw');
            try{measure(assist);}finally{assist.dispose();activePair=null;}
          }finally{WebGLRenderingContext.prototype.drawArrays=original;}
          return {rendered:report.length,softwareRendered:softwareCount,ordinaryIds:ids.size,peakGpuVertexBytes:peakBytes,peakMeshCount:peakMeshes,peakSoftwareSprites:peakSprites,lrAssistRendered:true,report};
        }''')
        assert result['rendered']==400 and result['softwareRendered']==400 and result['ordinaryIds']==400 and result['lrAssistRendered']
        assert len({row['id'] for row in result['report']})==400
        assert all(row['family']!='generic' and row['pixels']>=100 for row in result['report'])
        (out/'catalogue-400-render-audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
        print(f"Actual WebGL: {result['rendered']}/400 distinct catalogue IDs visible; LR assist separately visible; peak vertex payload {result['peakGpuVertexBytes']} bytes, {result['peakMeshCount']} meshes. Real iPhone frame rate / visual quality not established.")
        print(f"Actual software projection: {result['softwareRendered']}/400 distinct catalogue IDs visible, peak cached sprites {result['peakSoftwareSprites']}.")
        browser.close()
