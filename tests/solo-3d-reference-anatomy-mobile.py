"""Offline QA: real indexed pilot mesh viewed from above/below.
These are inspection renders, not gameplay screenshots or card art.
Production entry is separately verified in solo-3d-art-review-mobile.py.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from os import environ
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

out=Path('test-artifacts/solo3d');out.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory='www')) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':768,'height':768})
        page.route('**/*',lambda r:r.fulfill(content_type='text/html',body='<!doctype html><body></body>') if r.request.url==url+'/' else r.continue_() if r.request.url.startswith(url+'/') else r.abort())
        page.goto(url+'/',wait_until='domcontentloaded')
        page.evaluate("""()=>{document.body.replaceChildren();document.body.style.cssText='margin:0;background:#1b2019;display:grid;place-items:center;min-height:100vh';const c=document.createElement('canvas');c.id='inspection';c.width=c.height=720;c.style.cssText='width:720px;height:720px';document.body.append(c)}""")
        for name,ident in [('kamui','AI-093'),('volne','mv-classic-094')]:
            for view in ['dorsal','ventral']:
                result=page.evaluate("""async ([id,view])=>{
                  const {authoredPilotIndexedData,authoredPilotAnatomyInfo}=await import('/js/solo-sculpt-pilots.mjs');
                  const mesh=authoredPilotIndexedData({id},'idle',true),info=authoredPilotAnatomyInfo({id},true);
                  const c=document.querySelector('#inspection'),gl=c.getContext('webgl',{antialias:true,preserveDrawingBuffer:true});
                  if(!gl)throw Error('inspection WebGL unavailable');
                  const compile=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
                  const vs=compile(gl.VERTEX_SHADER,`attribute vec3 p;attribute vec3 n;attribute vec3 color;attribute float ao;uniform mediump float side;varying mediump vec3 normal;varying mediump vec3 rgb;varying mediump float shade;
                    void main(){gl_Position=vec4(p.x*side*.86,(p.y-.12)*.86,-p.z*side,1.);normal=n;rgb=color;shade=ao;}`);
                  const fs=compile(gl.FRAGMENT_SHADER,`precision mediump float;uniform mediump float side;varying mediump vec3 normal;varying mediump vec3 rgb;varying mediump float shade;
                    void main(){vec3 n=normalize(normal);if(!gl_FrontFacing)n=-n;
                      float lit=max(dot(n,normalize(vec3(-.25,-.35,side))),0.);float gloss=pow(max(dot(n,normalize(vec3(-.18,.25,side))),0.),22.);
                      vec3 diffuse=pow(max(rgb,vec3(.035)),vec3(1.6));
                      vec3 c=diffuse*(.54+.65*lit)*max(.55,shade)+vec3(.22,.20,.17)*gloss*.48;
                      gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(.75)),1.);}`);
                  const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
                  const vb=gl.createBuffer(),ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,mesh.data,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);
                  for(const [key,size,offset] of [['p',3,0],['n',3,12],['color',3,24],['ao',1,52]]){const a=gl.getAttribLocation(program,key);gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,size,gl.FLOAT,false,56,offset);}
                  gl.uniform1f(gl.getUniformLocation(program,'side'),view==='dorsal'?1:-1);
                  gl.viewport(0,0,c.width,c.height);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.clearColor(.11,.13,.105,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);gl.finish();
                  const pixels=new Uint8Array(c.width*c.height*4);gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
                  let visible=0;for(let i=0;i<pixels.length;i+=4)if(Math.abs(pixels[i]-28)+Math.abs(pixels[i+1]-33)+Math.abs(pixels[i+2]-27)>20)visible++;
                  if(gl.getError()!==gl.NO_ERROR)throw Error('inspection draw error');
                  gl.deleteBuffer(vb);gl.deleteBuffer(ib);gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
                  return {visible,vertices:info.vertexCount,triangles:info.triangleCount,sternum:info.groups.thoracicSternum.triangles,abdomen:info.groups.abdominalSternite.triangles};
                }""",[ident,view])
                assert result['visible']>15000,result
                assert result['sternum']>0 and result['abdomen']>0,result
                page.locator('#inspection').screenshot(path=str(out/f'anatomy-{name}-{view}.png'))
                print(name,view,'actual indexed mesh inspection',result)
        browser.close()
print('All four anatomical reference inspection views passed.')
