"""Isolated, magnified shader/geometry review, NOT a battle UI or iPhone capture.
The production stage uploads the real high-detail mesh and texture using the
same shader. QA-only uniforms center/rotate one insect, suppress shadow/opponent,
and read its actual WebGL framebuffer. No app/server state is used or changed.
"""
import base64,json
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

OUT=Path('test-artifacts/solo3d-closeup')
OUT.mkdir(parents=True,exist_ok=True)

REVIEW=r"""
async () => {
 const stageModule=await import('/js/solo-3d-stage.mjs');
 const {authoredPilotIndexedData}=await import('/js/solo-sculpt-pilots.mjs');
 const {STAGE_CAMERA_Z:cz,STAGE_CAMERA_Y:cy,STAGE_GROUND_OFFSET:off,STAGE_VIEW_SCALE:sx}=stageModule;
 if(![cz,cy,off,sx].every(Number.isFinite))throw Error('camera contract changed');
 const W=960,H=720,aspect=W/H;
 const ids=[{id:'AI-093',name:'神威クワガタ',rarity:'SSR'},{id:'mv-classic-094',name:'嵐峰角ヴォルネ',rarity:'SSR'}];
 const angles=[{label:'side',yaw:0,roll:0},{label:'dorsal',yaw:0,roll:1.14},
  {label:'front',yaw:-1.30,roll:.23},{label:'rear-oblique',yaw:1.02,roll:.60},
  {label:'ventral',yaw:0,roll:-1.92}];
 const p=WebGLRenderingContext.prototype,states=new WeakMap(),results=[];
 const original={};for(const n of ['getUniformLocation','uniform1f','uniform3f','drawElements','drawArrays','texImage2D'])original[n]=p[n];
 const state=gl=>{if(!states.has(gl))states.set(gl,{locations:{},names:new WeakMap(),values:{},texture:null});return states.get(gl);};
 p.getUniformLocation=function(program,name){const u=original.getUniformLocation.call(this,program,name);if(u){const s=state(this);s.locations[name]=u;s.names.set(u,name);}return u;};
 p.uniform1f=function(u,v){const s=state(this),n=s.names.get(u);if(n)s.values[n]=v;return original.uniform1f.call(this,u,v);};
 p.uniform3f=function(u,x,y,z){const s=state(this),n=s.names.get(u);if(n)s.values[n]=[x,y,z];return original.uniform3f.call(this,u,x,y,z);};
 p.texImage2D=function(...a){const s=state(this);if(a.length===9&&a[3]>1&&a[4]>1)s.textures=(s.textures||[]).concat([{width:a[3],height:a[4],bytes:a[8]?.byteLength||0}]);return original.texImage2D.apply(this,a);};
 let current=null,shot=null;
 function bound(data,angle){
  const c=Math.cos(angle.yaw),s=Math.sin(angle.yaw),cr=Math.cos(angle.roll),sr=Math.sin(angle.roll);
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(let i=0;i<data.length;i+=14){
   const x=c*data[i+1]+s*data[i],y=s*data[i+1]-c*data[i],
    wy=cr*y-sr*data[i+2],wz=sr*y+cr*data[i+2],proj=wz*cz+wy*cy;
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,proj);maxY=Math.max(maxY,proj);
  }
  return {minX,maxX,minY,maxY};
 }
 // Same camera scale for both species in each view, preserving their size
 // difference. Framing is intentional QA-only and reported alongside PNGs.
 const bounds=angles.map(a=>ids.map(card=>bound(authoredPilotIndexedData(card,'idle',true).data,a)));
 const zoom=angles.map((a,i)=>Math.min(2.5, ...bounds[i].flatMap(b=>[1.65/((b.maxX-b.minX)*sx),1.65/((b.maxY-b.minY)*sx*aspect)])));
 p.drawArrays=function(...a){if(!current)return original.drawArrays.apply(this,a);}; // skip ground ellipse
 p.drawElements=function(...a){
  if(!current)return original.drawElements.apply(this,a);
  const s=state(this),u=s.values;
  if(u.uShadow!==0||u.uFacing!==1)return; // selected model only
  if(this.canvas.width!==W||this.canvas.height!==H)return; // initial tiny validation pass
  const b=current.bounds,z=current.zoom;
  const one=(name,v)=>original.uniform1f.call(this,s.locations[name],v);
  one('uYaw',current.angle.yaw);one('uRoll',current.angle.roll);one('uTilt',0);one('uScale',z);
  original.uniform3f.call(this,s.locations.uOrigin,-(b.minX+b.maxX)*z/2,0,(off-(b.minY+b.maxY)*z/2)/cz);
  original.drawElements.apply(this,a);
  const pixels=new Uint8Array(W*H*4);this.readPixels(0,0,W,H,this.RGBA,this.UNSIGNED_BYTE,pixels);
  if(this.getError()!==this.NO_ERROR)throw Error('actual framebuffer read failed');
  const rgba=new Uint8ClampedArray(pixels.length);
  for(let y=0;y<H;y++)rgba.set(pixels.subarray((H-1-y)*W*4,(H-y)*W*4),y*W*4);
  const mask=new Uint8Array(W*H);
  let opaque=0,nonzero=0,partial=0,minX=W,maxX=-1,minY=H,maxY=-1,internalPartial=0;
  let minLum=255,maxLum=0;const rgbBins=new Set();
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const i=y*W+x,k=i*4,alpha=rgba[k+3];if(!alpha)continue;
   nonzero++;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   if(alpha<250){partial++;continue;}opaque++;mask[i]=1;
   const r=rgba[k],g=rgba[k+1],b=rgba[k+2],l=.299*r+.587*g+.114*b;minLum=Math.min(minLum,l);maxLum=Math.max(maxLum,l);
   rgbBins.add((r>>4)*256+(g>>4)*16+(b>>4));
  }
  // Opaque neighbors in four directions isolate internal transparency from
  // anti-aliased edges. Intentional jaw/leg gaps are not counted as holes.
  for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){
   const i=y*W+x;if(rgba[i*4+3]>=250||rgba[i*4+3]===0)continue;
   if(mask[i-2]&&mask[i+2]&&mask[i-2*W]&&mask[i+2*W])internalPartial++;
  }
  // Connected component statistics, preserving tiny antenna/leg segments
  // as evidence instead of pretending that silhouette isolation proves anatomy.
  const stack=new Int32Array(W*H),components=[];
  for(let i=0;i<mask.length;i++){
   if(!mask[i])continue;let top=1,count=0;stack[0]=i;mask[i]=0;
   while(top){const k=stack[--top];count++;const x=k%W,y=(k/W)|0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
     if((dx===0&&dy===0)||x+dx<0||x+dx>=W||y+dy<0||y+dy>=H)continue;
     const n=k+dy*W+dx;if(mask[n]){mask[n]=0;stack[top++]=n;}
    }
   }components.push(count);
  }
  components.sort((a,b)=>b-a);
  const c=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').putImageData(new ImageData(rgba,W,H),0,0);
  shot={png:c.toDataURL('image/png').split(',')[1],metrics:{model:current.card.id,angle:current.angle.label,zoom:z,
   width:W,height:H,bounds:[minX,minY,maxX,maxY],nonzero,opaque,partial,internalPartial,
   biggestComponent:components[0]||0,components:components.length,detachedRatio:1-(components[0]||0)/Math.max(1,opaque),
   minLum,maxLum,rgbBins:rgbBins.size,textureUploads:s.textures||[],drawTriangles:a[1]/3,
   camera:{cz,cy,off,sx}}};
 };
 try{
  for(let i=0;i<ids.length;i++){
   const card=ids[i];current={card,angle:angles[0],bounds:bounds[0][i],zoom:zoom[0]};
   const stage=stageModule.createSolo3dStage({player:card,cpu:ids[1-i],reducedMotion:true});
   if(!stage)throw Error('actual production renderer not available');
   document.body.append(stage.canvas);stage.canvas.width=W;stage.canvas.height=H;
   for(let j=0;j<angles.length;j++){
    current={card,angle:angles[j],bounds:bounds[j][i],zoom:zoom[j]};shot=null;
    if(!stage.refresh()||!shot)throw Error('actual mesh draw did not capture '+card.id+' '+angles[j].label);
    results.push(shot);
   }
   stage.dispose();stage.canvas.remove();
  }
 }finally{for(const n of Object.keys(original))p[n]=original[n];}
 return results;
}
"""

with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':1024,'height':800},reduced_motion='reduce')
        # An empty local origin, not the signed app and not its real battle
        # dialog. Import the same built production stage/module by URL.
        page.route('**/*',lambda r:r.fulfill(content_type='text/html',body='<!doctype html><body></body>') if r.request.url==url+'/' else r.continue_() if r.request.url.startswith(url+'/') else r.abort())
        page.goto(url+'/')
        shots=page.evaluate(REVIEW)
        browser.close()

assert len(shots)==10,len(shots)
metrics=[]
for shot in shots:
    m=shot['metrics'];name=m['model']+'-'+m['angle']
    (OUT/(name+'.png')).write_bytes(base64.b64decode(shot['png']))
    metrics.append(m)
(OUT/'metrics.json').write_text(json.dumps(metrics,indent=2))
for m in metrics:
    print(json.dumps(m))
    x0,y0,x1,y1=m['bounds']
    assert m['opaque']>6000 and m['drawTriangles']>1000,('missing silhouette/geometry',m)
    assert x0>=12 and y0>=12 and x1<m['width']-12 and y1<m['height']-12,('clipped inspection render',m)
    assert m['nonzero']<m['width']*m['height']*.85,('background not transparent',m)
    assert m['internalPartial']/m['opaque']<.003,('unexpected interior alpha leak',m)
    assert m['detachedRatio']<.15,('fragmented opaque silhouette; review limbs manually',m)
    assert m['maxLum']-m['minLum']>20 and m['rgbBins']>12,('flat/no material contrast',m)
    assert any(t['width']>=128 and t['height']>=128 and t['bytes']>0 for t in m['textureUploads']),('no actual material texture',m)
print('Ten actual production shader close-ups passed; QA camera and transparent background only, not a battle screen or iPhone capture.')
