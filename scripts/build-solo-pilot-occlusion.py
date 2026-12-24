"""Append packed Blender ray-traced AO to the existing distributable module.
Run export-solo-pilot-for-blender.mjs, inspect-solo-pilot-blender.py first.
"""
from pathlib import Path
import base64,json
root=Path.cwd()
maps=json.loads((root/'art-authoring/pilot-ao.json').read_text())
vals={}
for k,v in maps.items():
 b=base64.b64decode(v)
 q=[round(x/17) for x in b]
 packed=bytes(q[i]*16+(q[i+1] if i+1<len(q) else 15) for i in range(0,len(q),2))
 vals[k]=(len(q),base64.b64encode(packed).decode())
path=root/'js/solo-pilot-cuticle.mjs'
s=path.read_text().split('// BLENDER-AO-BEGIN')[0]
s+='// BLENDER-AO-BEGIN\n// Offline ray-traced ambient occlusion on pilot vertex topology; two 4-bit values per byte.\n'
s+='const ao64='+json.dumps(vals,separators=(',',':'))+';\n'
s+='''const ao=Object.fromEntries(Object.entries(ao64).map(([id,[count,b64]])=>[id,{count,packed:atob(b64)}]));
export function pilotOcclusion(card,vertexCount){
 const name=String(card?.name??card?.id),id=card?.catalogueId??(name==='神威クワガタ'?'AI-093':name==='嵐峰角ヴォルネ'?'mv-classic-094':'');
 const a=ao[id];if(!a||a.count!==vertexCount)return null;
 return i=>{const byte=a.packed.charCodeAt(i>>1),q=i&1?byte&15:byte>>4;return .62+.38*q/15;};
}
'''
path.write_text(s,encoding='utf8')
