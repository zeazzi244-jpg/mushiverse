"""Author two small per-part UV color atlases using repository-owned art.
Samples follow individual elytra, pronotum, head and mandible surface paths.
Stored as 128x128 RGB per pilot, no full card image or background. No network.
"""
from pathlib import Path
from PIL import Image
import math, base64,json
root=Path.cwd();N=64
def interp(v,t):
    x=min(len(v)-1.000001,max(0,t*(len(v)-1)));i=int(x);f=x-i
    return v[i]*(1-f)+v[i+1]*f
def ribbon(points,widths,u,t,flip=False):
    cx=interp([p[0] for p in points],t);cy=interp([p[1] for p in points],t)
    t0=max(0,t-.01);t1=min(1,t+.01)
    dx=interp([p[0] for p in points],t1)-interp([p[0] for p in points],t0)
    dy=interp([p[1] for p in points],t1)-interp([p[1] for p in points],t0)
    length=math.hypot(dx,dy) or 1
    w=interp(widths,t)*u*(-1 if flip else 1)
    return cx-dy/length*w,cy+dx/length*w
# t follows each actual card's centerline (front-to-rear for dorsal plates).
specs={
'AI-093':('assets/ai-insects/AI-093.webp',[
 ([(242,346),(244,400),(246,457),(244,511),(242,566)],[71,78,70,50,14]),
 ([(240,262),(240,282),(240,304),(239,320)],[51,65,67,55]),
 ([(241,201),(240,220),(240,241),(240,251)],[29,43,46,33]),
 ([(170,181),(130,157),(107,122),(100,86),(122,48),(153,23)],[13,15,13,10,9,5])]),
'mv-classic-094':('assets/cards/classic/mv-classic-094.webp',[
 ([(311,332),(335,345),(367,374),(398,402),(422,430)],[17,24,28,22,9]),
 ([(210,286),(225,303),(245,321),(258,338)],[11,15,19,10]),
 ([(155,276),(164,285),(180,297),(189,307)],[7,9,10,6]),
 ([(195,278),(240,247),(285,219),(330,191),(324,166),(303,145)],[9,9,8,8,6,4])])
}
out={}
for mid,(path,parts) in specs.items():
    image=Image.open(root/path).convert('RGB');atlas=bytearray(N*N*4*3)
    for part,(pathpts,widths) in enumerate(parts):
        ox=(part%2)*N;oy=(part//2)*N
        for j in range(N):
            t=j/(N-1)
            for i in range(N):
                u=i/(N-1)*2-1
                x,y=ribbon(pathpts,widths,u,t)
                pixel=image.getpixel((max(0,min(image.width-1,round(x))),max(0,min(image.height-1,round(y)))))
                # Compress baked specular peaks, retain multi-color source pattern.
                peak=max(pixel)/255
                factor=.88-.20*max(0,(peak-.65)/.35)
                rgb=[round(min(245,c*factor+6)) for c in pixel]
                pos=((oy+j)*(N*2)+ox+i)*3
                atlas[pos:pos+3]=bytes(rgb)
    out[mid]=base64.b64encode(atlas).decode()
p=root/'js/solo-pilot-cuticle.mjs'
s=p.read_text().split('// PILOT-ATLAS-BEGIN')[0]
s+='// PILOT-ATLAS-BEGIN\n// Four part-specific source pigment strips, two 128x128 RGB maps.\nconst atlas64='+json.dumps(out,separators=(',',':'))+';\n'
s+='''export const PILOT_ATLAS_SIZE=128;
export function pilotAtlasIdentity(card){
 const id=card?.catalogueId??card?.id,name=String(card?.name??card?.id);
 return id==='AI-093'||name==='神威クワガタ'?'AI-093':id==='mv-classic-094'||name==='嵐峰角ヴォルネ'?'mv-classic-094':null;
}
export function pilotAtlasData(card){
 const id=pilotAtlasIdentity(card);if(!id)return null;
 return Uint8Array.from(atob(atlas64[id]),c=>c.charCodeAt(0));
}
'''
p.write_text(s,encoding='utf8')
