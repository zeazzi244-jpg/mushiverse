"""Offline source mesh inspection + ambient occlusion bake in Blender.
The two source meshes are the actual production candidate, not final art.
No external tools, services, uploads, or database interaction.
"""
import bpy, struct, math, json, base64
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path
ROOT=Path.cwd()/'art-authoring'
def import_source(model_id):
    raw=(ROOT/'mesh-input'/f'{model_id}.f32').read_bytes()
    rows=list(struct.iter_unpack('<10f',raw))
    positions=[Vector(row[:3]) for row in rows]
    polygons=[(i,i+1,i+2) for i in range(0,len(rows),3)]
    mesh=bpy.data.meshes.new(model_id)
    mesh.from_pydata(positions,[],polygons);mesh.update()
    ob=bpy.data.objects.new(model_id,mesh);bpy.context.collection.objects.link(ob)
    for poly in mesh.polygons:poly.use_smooth=True
    mesh.normals_split_custom_set([rows[l.vertex_index][3:6] for l in mesh.loops])
    col=mesh.color_attributes.new(name='Cuticle',type='FLOAT_COLOR',domain='CORNER')
    for l in mesh.loops:
        row=rows[l.vertex_index];rgb=row[6:9]
        # sRGB-like renderer pigment to Blender linear display transform.
        col.data[l.index].color=tuple((max(0,c))**2.2 for c in rgb)+(1.0,)
    return ob, rows, positions, polygons
def bake_ao(rows,positions,polygons):
    tree=BVHTree.FromPolygons(positions,polygons,all_triangles=True)
    table={};out=bytearray()
    directions=[(0.0,0.0,1.0)]
    for theta in [math.pi*.26,math.pi*.43]:
        for k in range(6):
            a=2*math.pi*k/6
            directions.append((math.sin(theta)*math.cos(a),math.sin(theta)*math.sin(a),math.cos(theta)))
    for row in rows:
        key=tuple(round(x,5) for x in row[:6])
        if key not in table:
            p=Vector(row[:3]);n=Vector(row[3:6])
            if n.length<1e-6:table[key]=255
            else:
                n.normalize();t=n.cross(Vector((0,0,1)) if abs(n.z)<.85 else Vector((0,1,0))).normalized();b=n.cross(t)
                # Weight nearby occlusion, farther sky remains unoccluded.
                shade=0.
                for x,y,z in directions:
                    d=(t*x+b*y+n*z).normalized()
                    co,no,face,dist=tree.ray_cast(p+n*.003,d,.22)
                    if co is not None:shade+=1-min(1,dist/.22)
                table[key]=round(255*(1-.55*shade/len(directions)))
        out.append(table[key])
    return out
def material():
    m=bpy.data.materials.new('Cuticle - source pigment and physical roughness')
    m.use_nodes=True;n=m.node_tree.nodes;links=m.node_tree.links;bs=n.get('Principled BSDF')
    c=n.new('ShaderNodeVertexColor');c.layer_name='Cuticle';links.new(c.outputs['Color'],bs.inputs['Base Color'])
    bs.inputs['Metallic'].default_value=.56;bs.inputs['Roughness'].default_value=.30
    bs.inputs['Coat Weight'].default_value=.34;bs.inputs['Coat Roughness'].default_value=.23
    noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=145;noise.inputs['Detail'].default_value=3
    bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.21;bump.inputs['Distance'].default_value=.017
    links.new(noise.outputs['Fac'],bump.inputs['Height']);links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    return m
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
ao={};material=material()
for i,mid in enumerate(['AI-093','mv-classic-094']):
    ob,rows,positions,polys=import_source(mid);ob.data.materials.append(material)
    values=bake_ao(rows,positions,polys);ao[mid]=base64.b64encode(values).decode()
    print('AO',mid,len(values),min(values),max(values),sum(values)/len(values),flush=True)
    ob.location=(-1.15 if i==0 else 1.15,0,0)
    ob.rotation_euler.z=(-math.pi/2 if i==0 else math.pi/2)
(ROOT/'pilot-ao.json').write_text(json.dumps(ao),encoding='utf8')
# Orthographic studio material inspection of the actual source meshes. This
# view is intentionally not the app screenshot and is not sent as gameplay.
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.012));plane=bpy.context.object
soil=bpy.data.materials.new('Studio neutral slate');soil.diffuse_color=(.11,.105,.08,1);plane.data.materials.append(soil)
def aim(ob,pt):
    ob.rotation_euler=(Vector(pt)-ob.location).to_track_quat('-Z','Y').to_euler()
for loc,energy,size,col in [((-3,-4,5),950,3,(1,.86,.68)),((3,1,4),800,2.8,(.66,.78,1)),((0,3,5),550,2,(1,1,1))]:
    bpy.ops.object.light_add(type='AREA',location=loc);ob=bpy.context.object;ob.data.energy=energy;ob.data.shape='DISK';ob.data.size=size;ob.data.color=col;aim(ob,(0,0,0))
bpy.ops.object.camera_add(location=(0,-6.4,5.5));cam=bpy.context.object;cam.data.type='ORTHO';cam.data.ortho_scale=5.2;aim(cam,(0,0,.25))
scene=bpy.context.scene;scene.camera=cam;scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=False
scene.render.resolution_x=1000;scene.render.resolution_y=500;scene.render.resolution_percentage=100
scene.world.color=(.13,.13,.13);scene.view_settings.view_transform='AgX'
scene.render.filepath=str(ROOT/'pilot-studio-actual-mesh.png')
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'pilot-source-inspection.blend'))
bpy.ops.render.render(write_still=True)
