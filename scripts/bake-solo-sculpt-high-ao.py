"""Bake actual high-detail mesh self-occlusion via offline Blender BVH.
No generated screenshots or texture placeholders are used as game geometry.
"""
import base64, json, struct, math
from pathlib import Path
from mathutils import Vector
from mathutils.bvhtree import BVHTree
root=Path.cwd()/'art-authoring/sculpt-high'
for key in ['AI-093','mv-classic-094']:
    p=root/(key+'.json');m=json.loads(p.read_text());raw=base64.b64decode(m['vertices']);idx=base64.b64decode(m['indices'])
    rows=list(struct.iter_unpack('<hhhbbbBBBBB',raw))
    positions=[Vector((x/10000,y/10000,z/10000)) for x,y,z,*_ in rows]
    faces=list(struct.iter_unpack('<HHH',idx));bvh=BVHTree.FromPolygons(positions,faces,all_triangles=True)
    kernel=[(0,0,1)]
    for theta in (math.pi*.23,math.pi*.40):
        for j in range(8):
            phi=math.tau*j/8;kernel.append((math.sin(theta)*math.cos(phi),math.sin(theta)*math.sin(phi),math.cos(theta)))
    out=bytearray()
    for row,pos in zip(rows,positions):
        n=Vector((row[3]/127,row[4]/127,row[5]/127))
        if n.length<1e-6:out.append(255);continue
        n.normalize();t=n.cross(Vector((0,0,1)) if abs(n.z)<.85 else Vector((0,1,0))).normalized();b=n.cross(t)
        shadow=0
        for x,y,z in kernel:
            direction=(t*x+b*y+n*z).normalized();hit,_,_,dist=bvh.ray_cast(pos+n*.004,direction,.26)
            if hit is not None:shadow+=1-min(1,dist/.26)
        out.append(round(255*(1-.62*shadow/len(kernel))))
    m['ao']=base64.b64encode(out).decode();p.write_text(json.dumps(m,separators=(',',':')))
    print(key,'vertices',len(rows),'AO min/max',min(out),max(out),'mean',sum(out)/len(out),flush=True)
