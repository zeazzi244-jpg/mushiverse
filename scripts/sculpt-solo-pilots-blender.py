"""Individually traced, closed-volume pilot sculpts from owned card portraits.
Blender authoring source, not a card-image cutout/flat sprite. This prototype
stores actual model-space coordinates, faces, source pigments and rig groups.
The source is development-only until mobile integration/quality gates pass.
"""
import bpy, math, json, struct, base64, sys
from mathutils import Vector
from pathlib import Path
ROOT=Path.cwd();HIGH='--high' in sys.argv;OUT=ROOT/('art-authoring/sculpt-high' if HIGH else 'art-authoring/sculpt');OUT.mkdir(parents=True,exist_ok=True)
TAU=math.tau
def clamp(n,a,b):return max(a,min(b,n))
def catmull(p0,p1,p2,p3,t):
    return tuple(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t) for a,b,c,d in zip(p0,p1,p2,p3))
def smooth(points,closed=False,div=3):
    n=len(points);results=[]
    for i in range(n if closed else n-1):
        at=lambda k:points[k%n] if closed else points[clamp(k,0,n-1)]
        for j in range(div):results.append(catmull(at(i-1),at(i),at(i+1),at(i+2),j/div))
    if not closed:results.append(points[-1])
    return results
class Sculpt:
    def __init__(self,mid,path,center,ppm):
        self.id=mid;self.center=center;self.ppm=ppm;self.parts=[];self.pivots={}
        im=bpy.data.images.load(str(ROOT/path));self.w,self.h=im.size
        self.pix=list(im.pixels[:]);self.mat=bpy.data.materials.new(mid+' chitin');self.mat.use_nodes=True
        nodes=self.mat.node_tree.nodes;links=self.mat.node_tree.links;bs=nodes.get('Principled BSDF')
        attr=nodes.new('ShaderNodeVertexColor');attr.layer_name='Pigment';links.new(attr.outputs['Color'],bs.inputs['Base Color'])
        bs.inputs['Metallic'].default_value=.48;bs.inputs['Roughness'].default_value=.31;bs.inputs['Coat Weight'].default_value=.24
        tex=nodes.new('ShaderNodeTexNoise');tex.inputs['Scale'].default_value=155;tex.inputs['Detail'].default_value=4
        bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.28;bump.inputs['Distance'].default_value=.009
        links.new(tex.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    def pos(self,x,y,z):return ((x-self.center[0])/self.ppm,(self.center[1]-y)/self.ppm,z)
    def pigment(self,x,y,dark=1):
        ix=clamp(round(x),0,self.w-1);iy=clamp(round(y),0,self.h-1);i=((self.h-1-iy)*self.w+ix)*4
        # Compress portrait glints; real normals and shader supply moving light.
        c=self.pix[i:i+3];p=max(c)
        base=(.16,.047,.24) if self.id=='AI-093' else (.13,.043,.25)
        # Original card light streaks are not the chitin's diffuse albedo.
        # Retain their chroma/color direction but suppress white sky/reflections.
        bright=max(0,(p-.57)/.43)
        weight=.72-.31*bright
        return tuple(clamp((v*(.83-.24*bright)*weight+base[i]*(1-weight))*dark,.012,.80) for i,v in enumerate(c))
    def add(self,name,verts,faces,colors,g,metal,pivot=None):
        m=bpy.data.meshes.new(self.id+' '+name);m.from_pydata(verts,[],faces);m.update();m.validate()
        ob=bpy.data.objects.new(self.id+' '+name,m);bpy.context.collection.objects.link(ob)
        ob.data.materials.append(self.mat)
        color=m.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT')
        for i,c in enumerate(colors):color.data[i].color=tuple(v**2.2 for v in c)+(1.,)
        for f in m.polygons:f.use_smooth=True
        if pivot is not None:self.pivots[g]=self.pos(*pivot)
        self.parts.append((ob,colors,g,metal))
    def plate(self,name,outline,center,z,height,bottom,group=0,metal=.87,ridges=True):
        # Layered closed, thick curved cuticle. Different upper and lower
        # profiles plus intentional shallow sculpted dorsal relief.
        outline=smooth(outline,True,4 if HIGH else 2);n=len(outline);cx,cy=center
        verts=[];colors=[];faces=[]
        # Rings: dorsal peak -> curved flank -> ventral layer.
        rings=[(.17,.985),(.38,.94),(.60,.80),(.79,.60),(.92,.35),(1,.05),(.96,-.28),(.73,-.70),(.37,-.97)]
        if HIGH:rings=[(.10,.995),(.22,.98),(.34,.953),(.46,.895),(.58,.81),(.69,.71),(.79,.60),(.87,.48),(.94,.30),(1,.05),(.98,-.19),(.90,-.39),(.73,-.70),(.42,-.91)]
        for ri,(r,q) in enumerate(rings):
            for i,(x,y) in enumerate(outline):
                xx=cx+(x-cx)*r;yy=cy+(y-cy)*r
                micro=(math.sin(xx*.34+yy*.13)*math.sin(yy*.48)*.005+math.sin(i*.73+ri*.6)*.002) if ridges and q>0 else 0
                if HIGH and q>0:
                    # Anatomical blister/stria displacement, not a texture effect.
                    micro+=.0036*math.sin(xx*.48+yy*.26)*math.sin(yy*.33-xx*.16)
                    micro+=.0038*math.cos((xx-cx)*.22+math.sin(yy*.05)*.85)*(q*q)
                zz=z+(height*q if q>=0 else bottom*q)+micro
                verts.append(self.pos(xx,yy,zz));colors.append(self.pigment(xx,yy,.52 if q<0 else 1))
        for k in range(len(rings)-1):
            for j in range(n):
                jj=(j+1)%n;a=k*n+j;b=k*n+jj;c=(k+1)*n+j;d=(k+1)*n+jj
                faces.append((a,b,d,c))
        for root,sign in [(0,1),((len(rings)-1)*n,-1)]:
            c=len(verts);verts.append(self.pos(cx,cy,z+(height if sign>0 else -bottom)));colors.append(self.pigment(cx,cy,1 if sign>0 else .5))
            for j in range(n):
                f=(c,root+j,root+(j+1)%n)
                faces.append(f if sign>0 else f[::-1])
        self.add(name,verts,faces,colors,group,metal)
    def sweep(self,name,path,group,metal=.80,sides=12,pivot=None,texture_path=None,flatten=.75,spines=False):
        # Sweep cross sections along a sculpted three-dimensional path. Pixel
        # width is cross-section radius. Each path has real thickness in z.
        path=smooth(path,False,3 if HIGH else 2);sides=sides+2 if HIGH and sides>=8 else sides;verts=[];colors=[];faces=[]
        for j,(x,y,z,w) in enumerate(path):
            w=max(.65,w);a=path[max(0,j-1)];b=path[min(len(path)-1,j+1)]
            dx=b[0]-a[0];dy=b[1]-a[1];ll=math.hypot(dx,dy) or 1;nx=-dy/ll;ny=dx/ll
            for i in range(sides):
                phi=TAU*i/sides;co=math.cos(phi);si=math.sin(phi)
                xx=x+nx*w*co;yy=y+ny*w*co;zz=z+w/self.ppm*flatten*si
                if HIGH and w>3:zz+=.0019*math.sin(j*1.38+i*.71)*max(0,si)
                verts.append(self.pos(xx,yy,zz))
                if texture_path:
                    k=j/(len(path)-1);idx=min(len(texture_path)-2,int(k*(len(texture_path)-1)));f=k*(len(texture_path)-1)-idx;p=texture_path[idx];q=texture_path[idx+1]
                    tx=p[0]+(q[0]-p[0])*f;ty=p[1]+(q[1]-p[1])*f
                    col=self.pigment(tx+nx*min(6,w)*co,ty+ny*min(6,w)*co,.56 if si<-.15 else 1)
                else:col=self.pigment(xx,yy,.60 if si<-.15 else 1)
                if any(t in name for t in ('leg','limb','spur','claw','antenna','lamella','seta','tarsal')):
                    # Joint/limb drawing coordinates may cross the original
                    # art's background. Use dark chitin as the main pigment,
                    # only a restrained source-art tint on the raised surface.
                    ink=(.10,.033,.17) if self.id=='AI-093' else (.105,.035,.22)
                    col=tuple(ink[i]*.68+col[i]*.32 for i in range(3))
                if 'gold embossed' in name:
                    col=(.56,.31,.065) if si>=-.2 else (.26,.115,.025)
                colors.append(col)
        for j in range(len(path)-1):
            for i in range(sides):
                k=(i+1)%sides;faces.append((j*sides+i,j*sides+k,(j+1)*sides+k,(j+1)*sides+i))
        # True end caps, no open cylinders.
        faces.extend([tuple(reversed(range(sides))),tuple(range((len(path)-1)*sides,len(path)*sides))])
        self.add(name,verts,faces,colors,group,metal,pivot)
    def eye(self,x,y,z,rx,ry,rz,group=0):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24 if HIGH else 12,ring_count=14 if HIGH else 8,location=self.pos(x,y,z))
        ob=bpy.context.object;ob.name=self.id+' compound eye'
        ob.scale=(rx/self.ppm,ry/self.ppm,rz);bpy.ops.object.transform_apply(location=True,rotation=False,scale=True)
        color=ob.data.color_attributes.new(name='Pigment',type='FLOAT_COLOR',domain='POINT');colors=[]
        for i,v in enumerate(ob.data.vertices):
            c=(.06,.035,.07);colors.append(c);color.data[i].color=tuple(z**2.2 for z in c)+(1,)
        for f in ob.data.polygons:f.use_smooth=not HIGH
        ob.data.materials.append(self.mat);self.parts.append((ob,colors,group,.38))
    def export(self):
        # Indexed quantized vertex data. Per part: model-space position,
        # smoothed normals, 3-channel pigment, metal and articulated group.
        # Pose code will decode these before the normal production render.
        verts=bytearray();indices=bytearray();vc=0;tri=0
        for ob,colors,g,metal in self.parts:
            m=ob.data;m.calc_loop_triangles()
            # Ensure winding consistent before computing normals.
            import bmesh
            bm=bmesh.new();bm.from_mesh(m);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(m);bm.free();m.update();m.calc_loop_triangles()
            for v,c in zip(m.vertices,colors):
                x,y,z=v.co;nx,ny,nz=v.normal
                verts.extend(struct.pack('<hhhbbbBBBBB',round(x*10000),round(y*10000),round(z*10000),round(nx*127),round(ny*127),round(nz*127),*[round(clamp(k,0,1)*255) for k in c],round(metal*255),g))
            for t in m.loop_triangles:
                indices.extend(struct.pack('<HHH',*(vc+i for i in t.vertices)));tri+=1
            vc+=len(m.vertices)
        d=dict(id=self.id,vertices=base64.b64encode(verts).decode(),indices=base64.b64encode(indices).decode(),vertexCount=vc,triangleCount=tri,pivots=self.pivots)
        (OUT/f'{self.id}.json').write_text(json.dumps(d,separators=(',',':')),encoding='utf8')
        print('SCULPT',self.id,vc,tri,len(verts)+len(indices),flush=True)
        return d
# Two independently authored dorsal silhouettes. Kamui traces the symmetric
# card directly; Volne has an oblique card, so its dorsal widths are reconstructed
# by hand and its material source path follows the actual oblique armor.
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
k=Sculpt('AI-093','assets/ai-insects/AI-093.webp',(240,335),300)
k.plate('left elytron',[(238,330),(209,322),(173,330),(151,353),(149,397),(157,450),(177,504),(205,552),(238,582),(240,530),(239,442),(239,365)],(202,416),.295,.178,.135)
k.plate('right elytron',[(244,330),(275,323),(307,331),(329,354),(334,397),(325,450),(307,504),(278,553),(244,581),(242,530),(242,440),(242,364)],(278,416),.295,.184,.135)
k.plate('sculpted pronotum',[(240,238),(202,239),(175,249),(155,282),(160,301),(185,316),(235,335),(278,329),(313,300),(319,282),(298,256),(264,250)],(240,285),.31,.19,.13)
k.plate('head shield',[(239,186),(205,183),(176,193),(166,218),(179,244),(205,260),(240,264),(275,260),(301,251),(314,215),(304,193),(273,185)],(240,219),.328,.14,.12)
# Bilateral curved crescent claws, individually traced.
for side in [-1,1]:
    mirror=lambda x:240+side*(240-x)
    path=[(mirror(x),y,z,w) for x,y,z,w in [(187,202,.36,18),(153,177,.40,24),(121,143,.45,22),(106,110,.52,17),(108,76,.60,14),(122,47,.65,12),(150,20,.70,9),(184,7,.73,2)]]
    g=1 if side==-1 else 2
    k.sweep('crescent mandible',path,g,.9,14,pivot=path[0][:3],flatten=.72)
    k.sweep('gold embossed mandible crest',[(x,y,z+w/300*.69+0.006,max(.9,w*.115)) for x,y,z,w in path],g,.88,6,flatten=.54)
    k.sweep('gold embossed dorsal armor vein',[(mirror(237),333,.456,1.1),(mirror(204),338,.477,1.75),(mirror(176),350,.448,1.6),(mirror(159),378,.414,1.05),(mirror(154),414,.396,.55)],0,.87,5,flatten=.6)
    for j,(x,y,z,w,length) in enumerate([(153,177,.42,11,34),(121,143,.48,10,47),(106,110,.53,10,42),(108,76,.61,9,36),(122,47,.68,7,30)]):
        tooth=[(mirror(x),y,z,w),(mirror(x+length*.55),y-8,z+.028,w*.68),(mirror(x+length),y-14,z+.045,1)]
        k.sweep('curved inner tooth '+str(j),tooth,g,.87,8,flatten=.8)
    k.eye(mirror(172),222,.37,11,14,.037)
    ant=[(mirror(174),232,.35,3.6),(mirror(138),237,.34,2.5),(mirror(104),221,.36,1.6),(mirror(69),199,.37,2)]
    k.sweep('antenna',ant,0,.55,7,flatten=.8)
    for j in range(5):
        x=69+j*5
        k.sweep('lamella',[(mirror(x),199+j*2,.37,2.2),(mirror(x-3),189+j*2,.39,1.7),(mirror(x-5),185+j*2,.39,.8)],0,.55,6)
    # Five-segment legs with raised joints and ground-reaching tarsi.
    for q,leg in enumerate([
      [(185,275,.26,10),(143,250,.34,10),(112,255,.24,9),(79,237,.11,5),(51,220,.023,3),(44,223,.007,1.3)],
      [(183,303,.25,12),(126,307,.34,11),(93,332,.23,9),(61,356,.09,5),(43,373,.023,3),(42,384,.008,1.1)],
      [(187,319,.24,12),(128,382,.34,10),(105,431,.23,9),(80,481,.085,5),(62,527,.023,3),(66,539,.008,1.2)]]):
        path=[(mirror(x),y,z,w) for x,y,z,w in leg];g=3+q+(0 if side==-1 else 3)
        k.sweep('leg coxa and femur',path[:3],g,.81,10,pivot=path[0][:3],flatten=.79)
        k.sweep('leg tibia',path[2:5],g,.81,10,flatten=.66)
        k.sweep('leg tarsus',path[4:],g,.67,8,flatten=.80)
        for j in range(2,5):
            x,y,z,w=leg[j];k.sweep('tibial spur',[(mirror(x),y,z,w*.55),(mirror(x-10),y+9,max(.016,z-.028),1.2)],g,.69,7)
        x,y,z,w=leg[-2]
        for f in [-1,1]:k.sweep('tarsal claw',[(mirror(x),y,z,2),(mirror(x+f*5),y+(-7 if q==0 else 8),.017,1.6),(mirror(x+f*8),y+(-12 if q==0 else 12),.003,.5)],g,.52,6)
if HIGH:
    for side in [-1,1]:
        mirror=lambda x:240+side*(240-x);g=1 if side==-1 else 2
        # Paired sculpted longitudinal elytron grooves and dorsal gold
        # filigree, material ridges physically raised above the shell.
        for j in range(4):
            frac=j/4
            p=[(mirror(237-12*j),347,.416+frac*.022,1.1),(mirror(223-11*j),389,.459+frac*.008,1.4),(mirror(220-11*j),454,.436+frac*.010,1.15),(mirror(230-8*j),515,.388,.7)]
            k.sweep('gold embossed shell stria',p,0,.88,6,flatten=.52)
        # Gold-burnished pronotum etching and head margin.
        for j in range(3):
            k.sweep('gold embossed pronotum ridge',[(mirror(239),255+j*17,.443,1.0),(mirror(215-j*7),261+j*17,.474,1.5),(mirror(195-j*7),269+j*17,.437,1.0)],0,.88,6,flatten=.62)
        # Extra curved secondary serrations along the wide mandible crest.
        for j,(x,y,z) in enumerate([(148,172,.46),(119,137,.52),(105,103,.60),(109,70,.65)]):
            k.sweep('small chitin serration',[(mirror(x),y,z,3.0),(mirror(x-4),y-6,z+.013,1.7),(mirror(x-5),y-12,z+.019,.6)],g,.84,6)
        # Distinct palp and hooked mouthpart geometry below each jaw hinge.
        k.sweep('mouth palp',[(mirror(216),218,.33,4),(mirror(208),203,.31,3.2),(mirror(200),200,.30,1.9),(mirror(195),204,.30,.9)],0,.70,8)
        for q,(x,y,z) in enumerate([(112,255,.24),(93,332,.23),(105,431,.23)]):
            g=3+q+(0 if side==-1 else 3)
            for j in range(5):
                xx=x-3*j;yy=y+3*j
                k.sweep('tibial comb spur',[(mirror(xx),yy,z-.018*j,1.8),(mirror(xx-5),yy+7,z-.024*j,.45)],g,.73,5)
k.export()

class VolneSculpt(Sculpt):
    def pigment(self,x,y,dark=1):
        # Oblique portrait is not an orthographic texture source. A separately
        # reconstructed dorsal profile uses picked surface strips, not sky/rock.
        u=clamp((x-240)/90,-1,1)
        if y>=325 and abs(x-240)<95:
            t=clamp((y-325)/260,0,1);cx=310+112*t;cy=332+98*t;w=11+17*math.sin(math.pi*t)
        elif y>=250 and y<=327 and abs(x-240)<91:
            t=clamp((y-250)/77,0,1);cx=212+46*t;cy=286+52*t;w=12+7*math.sin(math.pi*t)
        elif y>=178 and y<250 and abs(x-240)<71:
            t=clamp((y-178)/72,0,1);cx=155+34*t;cy=276+31*t;w=7+4*math.sin(math.pi*t)
        elif y<208:
            t=clamp((208-y)/202,0,1)
            points=[(195,278),(240,247),(285,219),(330,191),(324,166),(303,145)]
            p=t*(len(points)-1);i=min(len(points)-2,int(p));f=p-i
            cx=points[i][0]+(points[i+1][0]-points[i][0])*f;cy=points[i][1]+(points[i+1][1]-points[i][1])*f;w=6
        else:
            t=clamp((y-220)/400,0,1);cx=221+114*t;cy=412+77*t;w=4
        return super().pigment(cx-u*w*.56,cy+u*w*.83,dark)
v=VolneSculpt('mv-classic-094','assets/cards/classic/mv-classic-094.webp',(240,335),300)
v.plate('left punctate elytron',[(238,331),(205,324),(173,332),(149,355),(141,396),(147,454),(169,512),(204,557),(238,580),(240,533),(239,442),(239,365)],(197,419),.315,.198,.153)
v.plate('right punctate elytron',[(244,331),(275,324),(308,332),(331,355),(340,397),(333,454),(312,510),(279,559),(244,580),(242,533),(242,441),(242,365)],(283,419),.315,.201,.153)
v.plate('wide ridged pronotum',[(240,235),(201,237),(168,246),(150,277),(148,294),(169,309),(195,318),(234,336),(271,334),(306,311),(330,296),(332,277),(311,248),(275,239)],(240,285),.335,.207,.14)
v.plate('broad antler head',[(240,178),(202,183),(176,196),(160,215),(164,234),(190,245),(220,263),(240,265),(267,262),(292,252),(312,235),(320,212),(303,192),(274,182)],(240,215),.34,.163,.12)
for side in [-1,1]:
    mirror=lambda x:240+side*(240-x);g=1 if side==-1 else 2
    path=[(mirror(x),y,z,w) for x,y,z,w in [(188,201,.38,18),(157,168,.44,21),(127,132,.53,18),(104,91,.64,15),(78,50,.76,12),(49,15,.83,7),(34,5,.87,1.3)]]
    v.sweep('long antler mandible',path,g,.9,14,pivot=path[0][:3],flatten=.67)
    for j,(x,y,z,w,length) in enumerate([(157,168,.46,10,27),(127,132,.56,10,47),(104,91,.67,10,59),(78,50,.78,8,58),(49,15,.84,6,44)]):
        tooth=[(mirror(x),y,z,w),(mirror(x+length*.50),y-10,z+.066,w*.55),(mirror(x+length),y-25,z+.095,1)]
        v.sweep('separate antler tine',tooth,g,.88,9,flatten=.69)
    v.eye(mirror(167),217,.39,12,14,.038)
    v.sweep('antenna',[(mirror(174),232,.35,3.8),(mirror(140),240,.36,2.6),(mirror(95),229,.375,2),(mirror(79),211,.395,1.8)],0,.50,8)
    for j in range(6):
        x=79+j*3.1;v.sweep('club lamella',[(mirror(x),211+j*2,.39,2.2),(mirror(x-1.5),200+j*2,.41,1.5),(mirror(x-5),195+j*2,.41,.8)],0,.50,6)
    for q,leg in enumerate([
        [(185,274,.29,13),(135,241,.39,12),(104,244,.27,11),(71,224,.11,6),(45,203,.023,3),(40,205,.007,1.1)],
        [(180,302,.27,13),(119,305,.36,13),(87,337,.25,10),(56,361,.10,6),(36,379,.023,3),(37,392,.007,1.1)],
        [(187,321,.25,14),(122,378,.36,12),(99,431,.26,10),(67,484,.096,6),(53,534,.024,3),(57,547,.007,1.2)]]):
        path=[(mirror(x),y,z,w) for x,y,z,w in leg];g=3+q+(0 if side==-1 else 3)
        v.sweep('limb coxa and femur',path[:3],g,.82,10,pivot=path[0][:3],flatten=.80)
        v.sweep('limb tibia',path[2:5],g,.82,10,flatten=.63)
        v.sweep('limb tarsus',path[4:],g,.66,8,flatten=.80)
        for j in range(1,5):
            x,y,z,w=leg[j];v.sweep('pointed tibial spur',[(mirror(x),y,z,w*.50),(mirror(x-13),y+11,max(.015,z-.025),1)],g,.70,7)
        x,y,z,w=leg[-2]
        for f in [-1,1]:v.sweep('hook claw',[(mirror(x),y,z,2.1),(mirror(x+f*6),y+(-6 if q==0 else 9),.018,1.7),(mirror(x+f*10),y+(-11 if q==0 else 13),.003,.6)],g,.50,6)
    # Short fur bristles under the pronotum and head, sculpted geometry.
    for j in range(22):
        y=245+j*4.0;x=159-4*math.sin(j*.6);zz=.25+.01*math.cos(j*.8)
        v.sweep('ventral seta',[(mirror(x),y,zz,1.4),(mirror(x-7),y+3,zz-.042,.55)],0,.35,4)
if HIGH:
    for side in [-1,1]:
        mirror=lambda x:240+side*(240-x);g=1 if side==-1 else 2
        # Volne has subtler, dark raised elytral growth lines and pronotum ribs.
        for j in range(5):
            p=[(mirror(238-12*j),342,.437+j*.008,1.18),(mirror(225-12*j),392,.486-j*.006,1.42),(mirror(224-12*j),453,.456-j*.005,1.15),(mirror(233-8*j),523,.400,.7)]
            v.sweep('punctate elytral ridge',p,0,.83,6,flatten=.57)
        for j in range(3):
            v.sweep('pronotum relief',[(mirror(239),248+j*20,.469,1.3),(mirror(211-j*9),260+j*20,.502,1.6),(mirror(193-j*9),270+j*18,.458,1.1)],0,.81,7,flatten=.63)
        for j,(x,y,z) in enumerate([(155,164,.53),(125,130,.60),(102,90,.71),(77,52,.81)]):
            v.sweep('secondary jaw spur',[(mirror(x),y,z,3.7),(mirror(x-5),y-8,z+.016,1.8),(mirror(x-7),y-15,z+.023,.7)],g,.86,6)
        v.sweep('mouth palp',[(mirror(214),220,.34,4.8),(mirror(207),207,.32,3.4),(mirror(199),200,.31,2.3),(mirror(195),204,.30,.8)],0,.69,8)
        for q,(x,y,z) in enumerate([(104,244,.27),(87,337,.25),(99,431,.26)]):
            g=3+q+(0 if side==-1 else 3)
            for j in range(6):
                xx=x-3*j;yy=y+3*j
                v.sweep('tibial serration comb',[(mirror(xx),yy,z-.019*j,2.0),(mirror(xx-6),yy+8,max(.018,z-.025*j),.5)],g,.71,5)
        for j in range(14):
            y=249+j*6;x=151-3*math.sin(j*.7);z=.275+.01*math.cos(j*.9)
            v.sweep('fine ventral hair',[(mirror(x),y,z,.95),(mirror(x-8),y+4,z-.044,.32)],0,.34,4)
v.export()
# Studio-only inspection: no gameplay/UI claim. Two models are separately
# built and grouped; create a source .blend and compare dorsal-oblique shapes.
for sculpt,i in [(k,0),(v,1)]:
    empty=bpy.data.objects.new(sculpt.id+' root',None);bpy.context.collection.objects.link(empty)
    for ob,*_ in sculpt.parts:ob.parent=empty
    empty.location=(-1.22 if i==0 else 1.22,0,0);empty.rotation_euler.z=-math.pi/2 if i==0 else math.pi/2
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.025))
ground=bpy.context.object;mat=bpy.data.materials.new('Neutral inspection ground');mat.diffuse_color=(.08,.075,.06,1);ground.data.materials.append(mat)
def aim(ob,p):ob.rotation_euler=(Vector(p)-ob.location).to_track_quat('-Z','Y').to_euler()
for loc,e,size,col in [((-3,-4,5),1000,3,(1,.86,.73)),((3,1,4),900,3,(.72,.81,1)),((0,3,5),450,2.5,(1,1,1))]:
    bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.data.energy=e;o.data.size=size;o.data.color=col;aim(o,(0,0,.2))
bpy.ops.object.camera_add(location=(0,-6.6,5.4));cam=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=5.3;aim(cam,(0,0,.3))
sc=bpy.context.scene;sc.camera=cam;sc.render.engine='CYCLES';sc.cycles.samples=32;sc.cycles.use_denoising=False
sc.render.resolution_x=1200;sc.render.resolution_y=550;sc.render.resolution_percentage=100;sc.world.color=(.13,.13,.13);sc.render.filepath=str(OUT/'studio-authored-two-sculpts.png')
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'two-authored-pilots.blend'))
bpy.ops.render.render(write_still=True)
