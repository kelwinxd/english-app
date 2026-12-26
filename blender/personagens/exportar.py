"""Exporta um personagem para a web (.glb), só com o que a câmera vê.

  blender -b <id>.blend --python exportar.py -- <id> <saida.glb> [previa.png]

Imprime a altura do tampo (MESA), usada em moveis.py e no app.
"""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [AQUI, os.path.join(AQUI, '..', 'leo')]
import leo_gestos as G
import poses, uniforme as U

args = sys.argv[sys.argv.index('--') + 1:]
ID, OUT, PREVIA = args[0], args[1], args[2] if len(args) > 2 else None
FACE = ('viseme_', 'eyeBlink', 'brow', 'mouthSmile', 'cheekSquint', 'eyeLook')
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
scene = bpy.context.scene
malhas = lambda: [o for o in bpy.data.objects if o.type == 'MESH' and o.parent == rig]
corpo = bpy.data.objects[ID]
CORTE = 0.80 * rig['topo'] / 1.88  # abaixo do tampo ninguém vê


# ---------- formas do corpo viram a malha; ficam só as do rosto ----------
def achatar(o):
    sk = o.data.shape_keys
    if sk:
        kb, n = sk.key_blocks, len(o.data.vertices)

        def ler(k):
            a = np.empty(n * 3, dtype=np.float32)
            k.data.foreach_get('co', a)
            return a
        base = ler(kb[0])
        rosto = lambda k: k.name.startswith(('viseme_', 'eye', 'brow', 'mouth', 'cheek', 'jaw', 'nose', 'tongue'))
        off = sum(((ler(k) - base) * k.value for k in kb[1:] if not rosto(k) and k.value), np.zeros(n * 3, dtype=np.float32))
        for k in kb:
            k.data.foreach_set('co', ler(k) + off)
        o.data.vertices.foreach_set('co', base + off)
        for k in list(kb)[1:]:
            mexe = np.abs(ler(k) - base - off).max() > 1e-4
            if not k.name.startswith(FACE) or not mexe:
                o.shape_key_remove(k)
            else:
                k.value = 0
        if len(o.data.shape_keys.key_blocks) == 1:
            o.shape_key_clear()
    apagar = {v.index for v in o.data.vertices if (o.matrix_world @ v.co).z < CORTE}
    for m in [m for m in o.modifiers if m.type == 'MASK']:  # o que a roupa esconde
        g = o.vertex_groups[m.vertex_group].index
        dentro = {v.index for v in o.data.vertices if any(x.group == g and x.weight > m.threshold for x in v.groups)}
        apagar |= dentro if m.invert_vertex_group else set(range(len(o.data.vertices))) - dentro
        o.modifiers.remove(m)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in apagar], context='VERTS')
    bm.to_mesh(o.data)
    bm.free()
    for m in o.modifiers:
        if m.type == 'SUBSURF':
            m.levels = m.render_levels = 0


for o in malhas():
    achatar(o)
for o in malhas():
    if not o.data.polygons:
        bpy.data.objects.remove(o)


# ---------- materiais: uma textura cada, no tamanho que a tela mostra ----------
def textura(m):
    ims = [n.image for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
    ims.sort(key=lambda i: any(w in i.name.lower() for w in ('normal', 'bump', 'spec', '_ao', '_n.')))
    return ims[0] if ims else None


def limpar_fora(o, img):
    """Pinta de liso o que nenhum triângulo usa: some do arquivo final."""
    w, h = img.size
    q = 64
    usado = np.zeros((q, q), dtype=bool)
    uv = o.data.uv_layers.active.data
    for p in o.data.polygons:
        us = [uv[i].uv for i in p.loop_indices]
        x0, x1 = (int(min(max(f(u.x for u in us), 0), .9999) * q) for f in (min, max))
        y0, y1 = (int(min(max(f(u.y for u in us), 0), .9999) * q) for f in (min, max))
        usado[max(0, y0 - 1):y1 + 2, max(0, x0 - 1):x1 + 2] = True
    a = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)
    mask = usado[(np.arange(h) * q // h)[:, None], (np.arange(w) * q // w)[None, :]]
    a[~mask, :3] = a[mask][:, :3].mean(0)
    img.pixels.foreach_set(a.ravel())
    img.update()
    img.pack()


def simples(o, tam, nome, alfa=False, rough=.6):
    m = o.data.materials[o.data.polygons[0].material_index]
    img = textura(m)
    if max(img.size) > tam:
        f = tam / max(img.size)
        img.scale(int(img.size[0] * f), int(img.size[1] * f))
    if not alfa:
        limpar_fora(o, img)
    novo = bpy.data.materials.new(nome)
    novo.use_nodes = True
    nt = novo.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = img
    nt.links.new(t.outputs[0], b.inputs['Base Color'])
    if alfa:
        nt.links.new(t.outputs[1], b.inputs['Alpha'])
    o.data.materials.clear()
    o.data.materials.append(novo)
    for p in o.data.polygons:
        p.material_index = 0


for o in malhas():
    n = o.name
    if o == corpo:
        simples(o, 2048, 'pele', rough=.55)
    elif 'suit' in n:
        simples(o, 1024, 'roupa', rough=.85)
    elif any(w in n for w in ('short', 'long', 'bob', 'ponytail', 'mechas')):
        simples(o, 1024, 'cabelo', True, .7)
    elif 'barba' in n:
        simples(o, 512, 'cabelo_barba', True, .7)
    elif 'eyebrow' in n:
        simples(o, 256, 'sobrancelha', True, .75)
    elif 'eyelash' in n:
        simples(o, 256, 'cilios', True, .75)
    elif 'poly' in n:
        simples(o, 512, 'olhos', True, .25)
    elif 'teeth' in n or 'tongue' in n:
        simples(o, 256, 'dentes' if 'teeth' in n else 'lingua', rough=.45)

# ---------- gestos ----------
G.usar(rig)
PB, FPS = rig.pose.bones, 30
scene.render.fps = FPS


def posar(pose):
    for b in PB:
        b.rotation_quaternion = pose.get(b.name, (1, 0, 0, 0))
    bpy.context.view_layer.update()


def baixo_da_mao():
    grupos = {g.index for g in corpo.vertex_groups if g.name.split('_')[0] in ('hand', 'index', 'middle', 'ring', 'pinky')}
    e = corpo.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = e.to_mesh()
    z = min((corpo.matrix_world @ v.co).z for v in me.vertices if any(g.group in grupos and g.weight > .5 for g in v.groups))
    e.to_mesh_clear()
    return z


posar(poses.repouso_padrao())
MESA = baixo_da_mao() - 0.002
if ID == 'frank':
    MESA = G.pos('upperarm_l').z - 0.36  # balcão de bar: alto, esconde o preparo
print('MESA', round(MESA, 3), 'TOPO', round(rig['topo'], 3), 'OMBRO', round(G.pos('upperarm_l').z, 3))
CLIPES = poses.gestos(ID, MESA)
rc = G.rot_char
TOMBA = 5.0 if ID == 'emma' else 0  # cabeça inclinada para a mão que apoia o queixo
inclina = lambda: {'neck_01': rc('neck_01', 0, TOMBA * .5, 0), 'head': rc('head', 0, TOMBA, 0)}


# ---------- objetos na mão (presos ao osso, na posição da pose de repouso) ----------
def na_mao(nome, vs, fs, mats, osso, sub=0, idx=None):
    """vs está no mundo, com o personagem na pose de repouso dele."""
    m = G.B[osso].matrix_local @ PB[osso].matrix.inverted()
    o = U.mesh(f'{ID}.{nome}', [tuple(m @ Vector(v)) for v in vs], fs, mats, rig, sub=0, idx=idx)
    U.weights_bone(o, osso)
    o.name = nome
    return o


def torno(perfil, c, n=24):
    vs = [(c[0] + r * math.cos(2 * math.pi * k / n), c[1] + r * math.sin(2 * math.pi * k / n), c[2] + z) for r, z in perfil for k in range(n)]
    fs = [(j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k) for j in range(len(perfil) - 1) for k in range(n)]
    return vs, fs


posar(CLIPES['repouso'][0][1])
if ID == 'frank':
    cx, cy, cz = poses.COPO(G.pos('upperarm_l').z - 0.20)
    vidro = U.mat('vidro', (.92, .96, 1), .05)
    vs, fs = torno([(.001, -.066), (.029, -.066), (.031, -.060), (.0375, .072), (.0355, .072), (.029, -.052), (.001, -.052)], (cx, cy, cz))
    na_mao('copo', vs, fs, [vidro], 'hand_l')
    # pano: volta por trás do copo e cai em pregas
    pano = U.mat('pano', (.80, .78, .72), .95)
    vs, NX, NZ = [], 22, 12
    for j in range(NZ):
        for i in range(NX):
            u, w = i / (NX - 1), j / (NZ - 1)
            a = math.radians(105 + 175 * u)
            r = .043 + .005 * math.sin(9 * u * math.pi) * (.4 + w) + .010 * w * w
            vs.append((cx + r * math.cos(a) - .004, cy + r * math.sin(a), cz + .085 - .175 * w - .025 * math.sin(math.pi * u) * w + .006 * math.sin(7 * u + 2)))
    fs = [(j * NX + i, j * NX + i + 1, (j + 1) * NX + i + 1, (j + 1) * NX + i) for j in range(NZ - 1) for i in range(NX - 1)]
    vs2 = [tuple(Vector(v) + (Vector(v) - Vector((cx, cy, v[2]))).normalized() * .004) for v in vs]
    n = len(vs)
    na_mao('pano', vs + vs2, fs + [tuple(k + n for k in f[::-1]) for f in fs], [pano], 'hand_r')
elif ID == 'daniel':
    # encostada no lado do indicador que fica para o polegar, apoiada entre os dois
    ind, pol = PB['index_03_r'].tail.copy(), PB['thumb_03_r'].tail.copy()
    lado = (pol - ind).normalized() * .011
    pega, base = ind + lado, PB['index_01_r'].head + lado * 1.6 + Vector((0, .01, .03))
    eixo = (base - pega).normalized()
    ponta = pega - eixo * min(.05, max(.012, (pega.z - MESA - .002) / max(.15, eixo.z)))
    q = Vector((0, 0, 1)).rotation_difference(eixo)
    caneta = U.mat('caneta', (.012, .02, .06), .25)
    vs, fs = torno([(.0003, 0), (.0035, .012), (.0042, .02), (.0042, .125), (.003, .135), (.0003, .136)], (0, 0, 0), 10)
    na_mao('caneta', [tuple(ponta + q @ Vector(v)) for v in vs], fs, [caneta], 'hand_r')

ad = rig.animation_data_create()


def clipe(nome, chaves):
    act = bpy.data.actions.new(nome)
    ad.action = act
    antes = {}
    for t, pose in chaves:
        for b, q in pose.items():
            q = q.copy()
            if b in antes and antes[b].dot(q) < 0:
                q = -q
            antes[b] = q
            PB[b].rotation_quaternion = q
            PB[b].keyframe_insert('rotation_quaternion', frame=t * FPS)
    tr = ad.nla_tracks.new()
    tr.name = nome
    tr.strips.new(nome, 0, act)
    ad.action = None
    for b in PB:
        b.rotation_quaternion = (1, 0, 0, 0)


if PREVIA:  # um quadro de cada gesto, com um tampo no lugar da mesa
    import leo_common as C
    C.studio((420, 520))
    scene.view_settings.view_transform = 'Standard'
    y0, y1 = (-0.72, -0.98) if ID == 'frank' else (-0.22, -0.9)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, (y0 + y1) / 2, MESA - .02))
    tampo = bpy.context.object
    tampo.scale = (2.4, abs(y1 - y0), .04)
    C.camera((0, 0, rig['topo'] - .42), 2.75, 62, dx=.14)
    scene.camera.location.z = 1.52
    lado = os.path.splitext(PREVIA)[0]
    for nome, ch in CLIPES.items():
        posar({**inclina(), **ch[len(ch) // 2][1]})
        scene.render.filepath = f'{lado}_{nome}.png'
        bpy.ops.render.render(write_still=True)
    if ID == 'daniel':  # confere a caneta de perto
        posar(CLIPES['repouso'][0][1])
        scene.camera.location, scene.camera.rotation_euler = (-.05, -1.3, MESA + .35), (Vector((-.12, -.45, MESA + .04)) - Vector((-.05, -1.3, MESA + .35))).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = f'{lado}_mao.png'
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(tampo)

for nome, chaves in CLIPES.items():
    clipe(nome, chaves)
T = 6.0
clipe('respirar', [(k * T / 24, {
    'spine_03': rc('spine_03', .9 * math.sin(a * 2), 0, .7 * math.sin(a)), 'spine_01': rc('spine_01', 0, .7 * math.sin(a), 0),
    'neck_01': rc('neck_01', 0, TOMBA * .5, 1.3 * math.sin(a)), 'head': rc('head', .9 * math.sin(a * 2 + 1), TOMBA + .8 * math.sin(a), 2.2 * math.sin(a + .5)),
}) for k in range(25) for a in [2 * math.pi * k / 24]])

bpy.ops.object.select_all(action='DESELECT')
rig.select_set(True)
for o in malhas():
    o.select_set(True)
print('TRIS', sum(len(p.vertices) - 2 for o in malhas() for p in o.data.polygons), {o.name: len(o.data.vertices) for o in malhas()})
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                          export_animations=True, export_animation_mode='NLA_TRACKS', export_morph=True, export_morph_normal=False,
                          export_morph_animation=False, export_image_format='WEBP', export_image_quality=82,
                          export_optimize_animation_size=True, export_def_bones=False)
print('OK', os.path.getsize(OUT))
