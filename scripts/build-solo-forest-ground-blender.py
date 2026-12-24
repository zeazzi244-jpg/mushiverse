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
soil=mat('organic compact humus',[(.045,.026,.012),(.13,.081,.042),(.27,.20,.11)],18,.91,.27)
rock=mat('weathered granular stone',[(.027,.028,.022),(.112,.108,.083),(.23,.224,.174)],9,.93,.26)
bark=mat('weathered wood',[(.016,.012,.008),(.072,.043,.019),(.15,.093,.046)],6,.88,.35)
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
for i in range(190):
    x=random.uniform(-5.8,5.8);y=random.uniform(-4.4,6)
    central=abs(x)<2.75 and abs(y)<1.7
    if central and random.random()<.72:continue
    sz=random.uniform(.018,.095) if central else random.uniform(.025,.22)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1 if central else 2,radius=1,location=(x,y,-.06+sz*.23));o=bpy.context.object;o.scale=(sz*random.uniform(.7,1.4),sz*random.uniform(.6,1.3),sz*random.uniform(.27,.65));o.rotation_euler.z=random.uniform(0,math.tau);o.data.materials.append(rock if random.random()<.75 else bark)
    for f in o.data.polygons:f.use_smooth=True
# Scattered curled leaves: low cost geometry, veins are separate raised ridges.
def leaf_obj(x,y,size,angle,material):
    body=[(-.48,0,0),(-.22,-.23,.03),(.12,-.21,.045),(.52,0,.015),(.11,.23,.04),(-.22,.20,.03),(0,0,.08)]
    c,s=math.cos(angle),math.sin(angle);vv=[(x+size*(a*c-b*s),y+size*(a*s+b*c),-.05+size*z) for a,b,z in body];ff=[(i,(i+1)%6,6) for i in range(6)]
    mesh=bpy.data.meshes.new('leaf');mesh.from_pydata(vv,[],ff);mesh.update();obj=bpy.data.objects.new('leaf litter',mesh);bpy.context.collection.objects.link(obj);obj.data.materials.append(material)
for i in range(125):
    x=random.uniform(-5,5);y=random.uniform(-3.6,5.5)
    if abs(x)<2.5 and abs(y)<1.5 and random.random()<.83:continue
    leaf_obj(x,y,random.uniform(.11,.43),random.uniform(0,math.tau),leaf if random.random()<.84 else green)
# Peripheral moss grows in low compact clumps; natural depth of field.
for i in range(115):
    x=random.choice([-1,1])*random.uniform(2.7,5.5);y=random.uniform(-2.6,6)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1,location=(x,y,-.045));o=bpy.context.object;r=random.uniform(.07,.25);o.scale=(r,r*random.uniform(.65,1.5),r*.32);o.data.materials.append(moss)
# sunlit grassy edge, kept outside the clear fighting plane. Thousands of
# narrow bent blades share one mesh and material (offline background only).
grass=mat('sunlit forest grass',[(.026,.065,.008),(.13,.29,.032),(.29,.48,.065)],7,.76,.05)
gv=[];gf=[]
for i in range(3100):
    x=random.uniform(-5.8,5.8);y=random.uniform(.7,5.6)
    if y<1.9 and abs(x)<2.8:continue
    h=random.uniform(.06,.34);w=random.uniform(.009,.024);ang=random.uniform(0,math.tau);dx=math.cos(ang);dy=math.sin(ang);bend=random.uniform(.025,.11)
    a=len(gv);gv.extend([(x-dx*w,y-dy*w,-.06),(x+dx*w,y+dy*w,-.06),(x+dy*bend*.45+dx*w*.65,y-dx*bend*.45+dy*w*.65,h*.5-.05),(x+dy*bend,y-dx*bend,h-.05),(x+dy*bend*.45-dx*w*.65,y-dx*bend*.45-dy*w*.65,h*.5-.05)])
    gf.extend([(a,a+1,a+2,a+4),(a+4,a+2,a+3)])
gm=bpy.data.meshes.new('clumping grass blades');gm.from_pydata(gv,[],gf);gm.update();go=bpy.data.objects.new('grass around clearing',gm);bpy.context.collection.objects.link(go);go.data.materials.append(grass)
# Tall irregular background trunks and soft foliage; distant bokeh.
for i in range(19):
    x=random.uniform(-8,8);y=random.uniform(4.3,12);h=random.uniform(3,9);r=random.uniform(.12,.44)
    bpy.ops.mesh.primitive_cone_add(vertices=18,radius1=r,radius2=r*.6,depth=h,location=(x,y,h/2-.1));o=bpy.context.object;o.rotation_euler.y=random.uniform(-.12,.12);o.data.materials.append(bark)
    for f in o.data.polygons:f.use_smooth=True
for i in range(58):
    x=random.uniform(-8,8);y=random.uniform(5,12);z=random.uniform(.45,5.4)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1,location=(x,y,z));o=bpy.context.object;r=random.uniform(.45,1.65);o.scale=(r,r*.8,r*.55);o.data.materials.append(green)
    for f in o.data.polygons:f.use_smooth=True
def aim(ob,p):ob.rotation_euler=(Vector(p)-ob.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.light_add(type='AREA',location=(-3,-3,6));o=bpy.context.object;o.data.energy=2300;o.data.size=4.0;o.data.color=(1,.93,.76);aim(o,(0,0,0))
bpy.ops.object.light_add(type='AREA',location=(3,3,5));o=bpy.context.object;o.data.energy=1450;o.data.size=5;o.data.color=(.68,.82,1);aim(o,(0,0,0))
bpy.ops.object.light_add(type='SUN',location=(-3,-4,8));o=bpy.context.object;o.data.energy=1.25;o.data.angle=.16;o.data.color=(1,.94,.80);aim(o,(0,0,0))
bpy.ops.object.camera_add(location=(0,-8,3.4));cam=bpy.context.object;cam.data.lens=43;aim(cam,(0,1,.30))
cam.data.dof.use_dof=True;cam.data.dof.focus_distance=7.65;cam.data.dof.aperture_fstop=1.45
sc=bpy.context.scene;sc.camera=cam;sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=False
sc.render.resolution_x=860;sc.render.resolution_y=940;sc.render.resolution_percentage=100;sc.world.use_nodes=True;bg=sc.world.node_tree.nodes.get('Background');bg.inputs['Color'].default_value=(.14,.20,.10,1);bg.inputs['Strength'].default_value=.65;sc.view_settings.view_transform='AgX';sc.render.filepath=str(out/'macro-forest.png')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'macro-forest.blend'));bpy.ops.render.render(write_still=True)
