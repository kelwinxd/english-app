"""Exporta o Leo para .glb (web). Uso: blender -b leo_lanchonete.blend --python exportar_web.py -- <saida.glb>"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh
from mathutils import Vector
import leo_gestos as G
from leo_common import meshes
OUT = sys.argv[sys.argv.index('--') + 1]
FACE = ('viseme_', 'eyeBlink', 'brow', 'mouthSmile', 'cheekSquint', 'mouthFunnel', 'mouthPucker', 'jawOpen', 'tongueOut', 'eyeLook')
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')

for o in meshes():
    sk = o.data.shape_keys
    if sk:
        kb = sk.key_blocks; n = len(o.data.vertices); basis = [v.co.copy() for v in kb[0].data]
        off = [Vector() for _ in range(n)]
        isface = lambda k: k.name.startswith(('viseme_', 'eye', 'brow', 'mouth', 'cheek', 'jaw', 'nose', 'tongue'))
        for k in kb[1:]:  # formas do corpo (altura, musculos...) viram a malha base
            if not isface(k) and k.value:
                for i in range(n): off[i] += (k.data[i].co - basis[i]) * k.value
        for k in kb:
            for i in range(n): k.data[i].co = k.data[i].co + off[i]
        for i, v in enumerate(o.data.vertices): v.co = basis[i] + off[i]
        for k in list(kb)[1:]:
            if not k.name.startswith(FACE): o.shape_key_remove(k)
            else: k.value = 0
        if len(o.data.shape_keys.key_blocks) == 1: o.shape_key_clear()
    masks = [m for m in o.modifiers if m.type == 'MASK']
    if masks:  # apaga de vez o que a roupa esconde
        kill = set()
        for m in masks:
            g = o.vertex_groups[m.vertex_group].index
            ins = {v.index for v in o.data.vertices if any(x.group == g and x.weight > m.threshold for x in v.groups)}
            kill |= ins if m.invert_vertex_group else set(range(len(o.data.vertices))) - ins
            o.modifiers.remove(m)
        bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.verts[i] for i in kill], context='VERTS'); bm.to_mesh(o.data); bm.free()
    for m in o.modifiers:
        if m.type == 'SUBSURF': m.levels = m.render_levels = 0 if 'aba' not in o.name and 'bone' not in o.name else 1

def base_image(m):
    ims = [n.image for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
    ims.sort(key=lambda i: any(w in i.name.lower() for w in ('normal', 'bump', 'spec', '_n.')))
    return ims[0] if ims else None
def simple(m, size, alpha=False, tint=None, rough=.6):
    img = base_image(m); nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(b.outputs[0], out.inputs[0])
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = 0
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
    if max(img.size) > size: f = size / max(img.size); img.scale(int(img.size[0] * f), int(img.size[1] * f))
    src = t.outputs[0]
    if tint:
        x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1
        nt.links.new(src, x.inputs[6]); x.inputs[7].default_value = (*tint, 1); src = x.outputs[2]
    nt.links.new(src, b.inputs['Base Color'])
    if alpha: nt.links.new(t.outputs[1], b.inputs['Alpha'])
    print('MAT', m.name, img.name, tuple(img.size))
for o in meshes():
    n = o.name
    if n == 'Leo':
        for p in o.data.polygons: p.material_index = 0
        m0 = o.data.materials[0]; o.data.materials.clear(); o.data.materials.append(m0); simple(m0, 2048, rough=.55)
        for p in o.data.polygons: p.material_index = 0
    elif 'casualsuit' in n:
        for m in o.data.materials:
            if m.name.startswith('Camiseta'):  # cor lisa, sem a transparencia da textura
                b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
                for l in list(b.inputs['Alpha'].links): m.node_tree.links.remove(l)
                b.inputs['Alpha'].default_value = 1
            if m.name.startswith('Calca'): simple(m, 512, tint=(.10, .09, .085), rough=.9)
    elif any(w in n for w in ('short', 'eyebrow', 'eyelash')): simple(o.data.materials[0], 1024 if 'short' in n else 512, alpha=True, rough=.75)
    elif any(w in n for w in ('poly', 'teeth', 'tongue', 'shoes')): simple(o.data.materials[0], 512, alpha='poly' in n, rough=.25 if 'poly' in n else .45)

# ---------- gestos: um clipe para cada ----------
G.usar(rig); PB = rig.pose.bones; FPS = 30; bpy.context.scene.render.fps = FPS
ad = rig.animation_data_create()
def clip(name, keys):
    act = bpy.data.actions.new(name); ad.action = act; prev = {}
    for t, pose in keys:
        for b, q in pose.items():
            if b in prev and prev[b].dot(q) < 0: q = -q
            prev[b] = q.copy(); PB[b].rotation_quaternion = q; PB[b].keyframe_insert('rotation_quaternion', frame=t * FPS)
    tr = ad.nla_tracks.new(); tr.name = name; tr.strips.new(name, 0, act); ad.action = None
    for b in PB: b.rotation_quaternion = (1, 0, 0, 0)
both = lambda r, l: {**G.arm_pose('r', *r), **G.arm_pose('l', *l)}
R, L = G.REST['r'], G.REST['l']
rest = both(R, L)
clip('repouso', [(0, rest), (1, rest)])
clip('acenar', [(0, rest), (.35, both(G.wave(-.1), L)), (.55, both(G.wave(.16), L)), (.75, both(G.wave(-.12), L)), (.95, both(G.wave(.14), L)), (1.15, both(G.wave(0), L)), (1.6, rest)])
clip('receber', [(0, rest), (.45, both(G.OPEN['r'], G.OPEN['l'])), (1.1, both(G.OPEN['r'], G.OPEN['l'])), (1.6, rest)])
clip('oferecer', [(0, rest), (.4, both(G.ASK['r'], L)), (1.2, both(G.ASK['r'], L)), (1.7, rest)])
clip('cinco', [(0, rest), (.35, both(G.FIVE['r'], L)), (1.0, both(G.FIVE['r'], L)), (1.5, rest)])
T = 6.0
clip('respirar', [(k * T / 24, {'spine_03': G.rot_char('spine_03', .9 * math.sin(a * 2), 0, .7 * math.sin(a)), 'spine_01': G.rot_char('spine_01', 0, .7 * math.sin(a), 0),
     'neck_01': G.rot_char('neck_01', 0, 0, 1.3 * math.sin(a)), 'head': G.rot_char('head', .9 * math.sin(a * 2 + 1) , .8 * math.sin(a), 2.2 * math.sin(a + .5))}) for k in range(25) for a in [2 * math.pi * k / 24]])

bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
for o in meshes(): o.select_set(True)
print('TRIS', sum(len(p.vertices) - 2 for o in meshes() for p in o.data.polygons))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
    export_animations=True, export_animation_mode='NLA_TRACKS', export_morph=True, export_morph_normal=False, export_morph_animation=False,
    export_image_format='WEBP', export_image_quality=82, export_optimize_animation_size=True, export_def_bones=False)
print('OK', os.path.getsize(OUT))
