"""Render an original macro woodland clearing for the battle stage.
Offline Blender geometry/materials only; no external images or charges.
No insects included; moving 3D fighters and shadows are rendered separately.
"""
import bpy, random, math
from mathutils import Vector
from pathlib import Path
ROOT=Path.cwd();out=ROOT/'art-authoring/forest';out.mkdir(parents=True,exist_ok=True)
random.seed(2809);bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
def mat(name,colors,scale=8,rough=.82,bump=.15):
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree.nodes;l=m.node_tree.links;bs=n.get('Principled BSDF')
    bs.inputs['Roughness'].default_value=rough
    geo=n.new('ShaderNodeNewGeometry');noise=n.new('ShaderNodeTexNoise');l.new(geo.outputs['Position'],noise.inputs['Vector']);noise.inputs['Scale'].default_value=scale;noise.inputs['Detail'].default_value=4;noise.inputs['Roughness'].default_value=.74
    ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.22;ramp.color_ramp.elements[0].color=(*colors[0],1);ramp.color_ramp.elements[1].position=.80;ramp.color_ramp.elements[1].color=(*colors[-1],1)
    e=ramp.color_ramp.elements.new(.52);e.color=(*colors[1],1);l.new(noise.outputs['Fac'],ramp.inputs[0]);l.new(ramp.outputs['Color'],bs.inputs['Base Color'])
    micro=n.new('ShaderNodeTexNoise');l.new(geo.outputs['Position'],micro.inputs['Vector']);micro.inputs['Scale'].default_value=scale*8;micro.inputs['Detail'].default_value=3
    bn=n.new('ShaderNodeBump');bn.inputs['Strength'].default_value=bump;bn.inputs['Distance'].default_value=.035;l.new(micro.outputs['Fac'],bn.inputs['Height']);l.new(bn.outputs['Normal'],bs.inputs['Normal'])
    return m
soil=mat('organic compact humus',[(.035,.020,.009),(.115,.073,.034),(.26,.195,.095)],9,.91,.42)
rock=mat('weathered granular stone',[(.027,.028,.022),(.112,.108,.083),(.23,.224,.174)],9,.93,.26)
bark=mat('weathered wood',[(.014,.010,.006),(.061,.041,.021),(.15,.104,.053)],10,.92,.54)
moss=mat('small moss clusters',[(.021,.048,.012),(.103,.181,.031),(.24,.29,.08)],12,.94,.27)
green=mat('dry understory foliage',[(.018,.043,.008),(.061,.123,.023),(.18,.26,.06)],5,.88,.13)
leaf=mat('leaf litter',[(.033,.017,.006),(.14,.068,.019),(.32,.172,.047)],10,.88,.20)
# Detailed but level central floor (the models stand on z=0 in the app).
n=100;verts=[];faces=[]
for j in range(n+1):
    y=-7+j*17/n
    for i in range(n+1):
        x=-9+i*18/n;z=-.08+.023*math.sin(x*4.3)*math.sin(y*4.7)+.015*math.cos(x*13+y*7)
        verts.append((x,y,z))
for j in range(n):
    for i in range(n):
        a=j*(n+1)+i;faces.append((a,a+1,a+n+2,a+n+1))
me=bpy.data.meshes.new('forest floor');me.from_pydata(verts,[],faces);me.update();p=bpy.data.objects.new('forest floor',me);bpy.context.collection.objects.link(p);p.data.materials.append(soil)
for f in me.polygons:f.use_smooth=True
# Small stones at edges and fine grit across foreground. Keep central combat
# platform relatively clear to avoid the false appearance of elevated fighters.
for i in range(320):
    x=random.uniform(-5.8,5.8);y=random.uniform(-4.4,6)
    central=abs(x)<2.75 and abs(y)<1.7
    if central and random.random()<.72:continue
    sz=random.uniform(.008,.034) if central else random.uniform(.018,.105)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1 if central else 2,radius=1,location=(x,y,-.06+sz*.23));o=bpy.context.object;o.scale=(sz*random.uniform(.7,1.4),sz*random.uniform(.6,1.3),sz*random.uniform(.27,.65));o.rotation_euler.z=random.uniform(0,math.tau);o.data.materials.append(rock if random.random()<.75 else bark)
    for f in o.data.polygons:f.use_smooth=True
# Scattered curled leaves: low cost geometry, veins are separate raised ridges.
def leaf_obj(x,y,size,angle,material):
    body=[(-.48,0,0),(-.22,-.23,.03),(.12,-.21,.045),(.52,0,.015),(.11,.23,.04),(-.22,.20,.03),(0,0,.08)]
    c,s=math.cos(angle),math.sin(angle);vv=[(x+size*(a*c-b*s),y+size*(a*s+b*c),-.05+size*z) for a,b,z in body];ff=[(i,(i+1)%6,6) for i in range(6)]
    mesh=bpy.data.meshes.new('leaf');mesh.from_pydata(vv,[],ff);mesh.update();obj=bpy.data.objects.new('leaf litter',mesh);bpy.context.collection.objects.link(obj);obj.data.materials.append(material)
for i in range(200):
    x=random.uniform(-5,5);y=random.uniform(-3.6,5.5)
    if abs(x)<2.5 and abs(y)<1.5 and random.random()<.83:continue
    leaf_obj(x,y,random.uniform(.045,.22),random.uniform(0,math.tau),leaf if random.random()<.84 else green)
# Peripheral moss grows in low compact clumps; natural depth of field.
for i in range(115):
    x=random.choice([-1,1])*random.uniform(2.7,5.5);y=random.uniform(-2.6,6)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1,location=(x,y,-.045));o=bpy.context.object;r=random.uniform(.07,.25);o.scale=(r,r*random.uniform(.65,1.5),r*.32);o.data.materials.append(moss)
# sunlit grassy edge, kept outside the clear fighting plane. Thousands of
# narrow bent blades share one mesh and material (offline background only).
grass=mat('sunlit forest grass',[(.026,.065,.008),(.13,.29,.032),(.29,.48,.065)],7,.76,.05)
gv=[];gf=[]
for i in range(4200):
    x=random.uniform(-5.8,5.8);y=random.uniform(.65,5.6)
    if y<1.9 and abs(x)<2.8:continue
    h=random.uniform(.035,.23);w=random.uniform(.006,.017);ang=random.uniform(0,math.tau);dx=math.cos(ang);dy=math.sin(ang);bend=random.uniform(.025,.11)
    a=len(gv);gv.extend([(x-dx*w,y-dy*w,-.06),(x+dx*w,y+dy*w,-.06),(x+dy*bend*.45+dx*w*.65,y-dx*bend*.45+dy*w*.65,h*.5-.05),(x+dy*bend,y-dx*bend,h-.05),(x+dy*bend*.45-dx*w*.65,y-dx*bend*.45-dy*w*.65,h*.5-.05)])
    gf.extend([(a,a+1,a+2,a+4),(a+4,a+2,a+3)])
gm=bpy.data.meshes.new('clumping grass blades');gm.from_pydata(gv,[],gf);gm.update();go=bpy.data.objects.new('grass around clearing',gm);bpy.context.collection.objects.link(go);go.data.materials.append(grass)
# Real leaf silhouettes, forked branches and furrowed bark instead of bokeh balls.
# All thousands of leaflets are merged into one static mesh, separate from combat.
def twig(a,b,r0,r1,material):
    a,b=Vector(a),Vector(b);delta=b-a
    bpy.ops.mesh.primitive_cone_add(vertices=9,radius1=r0,radius2=r1,depth=delta.length,location=(a+b)/2)
    o=bpy.context.object;o.rotation_euler=delta.to_track_quat('Z','Y').to_euler();o.data.materials.append(material)
    for f in o.data.polygons:f.use_smooth=True
lv=[];lf=[];lm=[]
def leaflet(center,length,width,direction):
    c=Vector(center);u=Vector(direction).normalized()
    v=u.cross(Vector((0,0,1)))
    if v.length<.01:v=Vector((1,0,0))
    v.normalize();n=u.cross(v).normalized()
    a=len(lv)
    lv.extend([tuple(c-u*length*.53),tuple(c-u*length*.18+v*width*.48),tuple(c+u*length*.20+v*width*.36),tuple(c+u*length*.53),tuple(c+u*length*.20-v*width*.36),tuple(c-u*length*.18-v*width*.48),tuple(c+n*length*.075)])
    for i in range(6):lf.append((a+i,a+(i+1)%6,a+6));lm.append(random.randrange(3))
leaf_colors=[green,moss,mat('sunlit jade leaf',[(.026,.065,.01),(.11,.24,.035),(.27,.39,.07)],8,.76,.14)]
for i in range(23):
    x=random.uniform(-5.7,5.7);y=random.uniform(2.4,9.5);h=random.uniform(2.6,7);r=random.uniform(.10,.33)
    mid=(x+random.uniform(-.24,.24),y+random.uniform(-.16,.16),h*.55)
    top=(mid[0]+random.uniform(-.6,.6),mid[1]+random.uniform(-.4,.4),h)
    twig((x,y,-.10),mid,r,r*.62,bark);twig(mid,top,r*.62,r*.18,bark)
    for j in range(7):
        z=random.uniform(.40,h*.85);angle=random.uniform(0,math.tau);radius=random.uniform(.18,.7)
        tip=(x+radius*math.cos(angle),y+radius*math.sin(angle),z+random.uniform(.16,.55));twig((x,y,z),tip,r*.19,r*.045,bark)
        for k in range(30):
            p=(tip[0]+random.uniform(-.32,.32),tip[1]+random.uniform(-.32,.32),tip[2]+random.uniform(-.26,.26))
            ang=random.uniform(0,math.tau);leaflet(p,random.uniform(.12,.35),random.uniform(.055,.15),(math.cos(ang),math.sin(ang),random.uniform(-.5,.5)))
# Low natural fern/broadleaf understory at the rear, never in front of either insect.
for i in range(68):
    x=random.uniform(-3,3);y=random.uniform(.80,3.4)
    if abs(x)<2.3 and y<1.05:continue
    for j in range(random.randint(4,7)):
        angle=random.uniform(0,math.tau);u=(math.cos(angle),math.sin(angle));length=random.uniform(.13,.45)
        for k in range(1,6):
            t=k/6;center=(x+u[0]*length*t,y+u[1]*length*t,.03+length*math.sin(t*2.1)*.60)
            for sign in (-1,1):
                direction=(u[0]*.55-sign*u[1]*.84,u[1]*.55+sign*u[0]*.84,.24)
                leaflet(center,length*.38*(1-t*.58),length*.14*(1-t*.65),direction)
mesh=bpy.data.meshes.new('layered leaf and fern silhouettes');mesh.from_pydata(lv,[],lf);mesh.update();o=bpy.data.objects.new('woodland foliage canopy',mesh);bpy.context.collection.objects.link(o)
for m in leaf_colors:o.data.materials.append(m)
for f,k in zip(mesh.polygons,lm):f.material_index=k
def aim(ob,p):ob.rotation_euler=(Vector(p)-ob.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.light_add(type='AREA',location=(-3,-3,6));o=bpy.context.object;o.data.energy=1550;o.data.size=3.0;o.data.color=(1,.93,.76);aim(o,(0,0,0))
bpy.ops.object.light_add(type='AREA',location=(3,3,5));o=bpy.context.object;o.data.energy=900;o.data.size=4;o.data.color=(.68,.82,1);aim(o,(0,0,0))
bpy.ops.object.light_add(type='SUN',location=(-3,-4,8));o=bpy.context.object;o.data.energy=1.50;o.data.angle=.11;o.data.color=(1,.94,.80);aim(o,(0,0,0))
# 20-degree stage camera, same 4.167 world-unit width as the live renderer.
# Its optical centre projects floor y=0 to NDC -0.096; keep the floor aligned.
bpy.ops.object.camera_add(location=(0,-8,3.124));cam=bpy.context.object
cam.data.type='ORTHO';cam.data.ortho_scale=2/.48;aim(cam,(0,0,.20/.94))
# Mild atmospheric depth but no giant defocused spheres / forced blur.
cam.data.dof.use_dof=False
sc=bpy.context.scene;sc.camera=cam;sc.render.engine='CYCLES';sc.cycles.samples=64;sc.cycles.use_denoising=False
sc.render.resolution_x=820;sc.render.resolution_y=820;sc.render.resolution_percentage=100;sc.world.use_nodes=True;bg=sc.world.node_tree.nodes.get('Background');bg.inputs['Color'].default_value=(.14,.20,.10,1);bg.inputs['Strength'].default_value=.65;sc.view_settings.view_transform='AgX';sc.render.filepath=str(out/'macro-forest.png')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'macro-forest.blend'));bpy.ops.render.render(write_still=True)
