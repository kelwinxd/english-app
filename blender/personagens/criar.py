"""Monta um personagem das ocasiões com o MPFB.

  blender -b --python criar.py -- <daniel|ryan|emma|frank> <saida.blend> [previa.png]

Requer MPFB 2.0.18+ e os pacotes makehuman_system_assets, visemes02 e faceunits01.
"""
import bpy, importlib, math, os, sys
import numpy as np
from mathutils import Vector

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [AQUI, os.path.join(AQUI, '..', 'leo')]
from fichas import FICHAS
import uniforme as U
import pelos
import visual

args = sys.argv[sys.argv.index('--') + 1:]
ID, OUT, PREVIA = args[0], args[1], args[2] if len(args) > 2 else None
F = FICHAS[ID]

bpy.ops.wm.read_homefile(use_empty=True)
import addon_utils
bpy.context.preferences.use_preferences_save = False  # não altera as preferências do usuário
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True, persistent=True)
sv = importlib.import_module('bl_ext.user_default.mpfb.services')
HS, FS, TS = sv.HumanService, sv.FaceService, sv.TargetService
DADOS = sv.LocationService.get_user_data()


# ---------- cores: refaz a textura mantendo as dobras ----------
def linear(c):
    c = np.asarray(c, dtype=np.float32) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def pixels(img):
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def gravar(img, a):
    img.pixels.foreach_set(np.clip(a, 0, 1).astype(np.float32).ravel())
    img.update()
    img.pack()


def imagem(obj, parte='diffuse'):
    for m in obj.data.materials:
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image and parte in n.image.name.lower():
                return n.image
    return next(n.image for m in obj.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image)


def tingir(obj, cor, contraste=1.0):
    """Troca a cor de cabelo ou sobrancelha, preservando os fios."""
    img = imagem(obj)
    a = pixels(img)
    lum = a[..., :3].mean(-1)
    vis = a[..., 3] > 0.3
    f = (lum / max(1e-3, lum[vis].mean())) ** contraste
    a[..., :3] = np.asarray(cor, dtype=np.float32) / 255 * np.clip(f, 0.25, 2.2)[..., None]
    gravar(img, a)


def tecido(obj, nome, cor):
    """Pinta a camisa lisa: a cor nova recebe a sombra das dobras (AO e relevo)."""
    pasta = os.path.join(DADOS, 'clothes', nome)
    img = imagem(obj)
    a = pixels(img)
    h, w = a.shape[:2]
    cor = np.asarray(cor, dtype=np.float32) / 255
    if nome == 'male_elegantsuit01':
        lum = a[..., :3].mean(-1)
        x, y = np.arange(w) / w, 1 - np.arange(h)[:, None] / h  # y a partir do topo
        # colarinho e gravata ficam como estão (o ombro do paletó encosta neles na textura)
        gravata = (x > 0.345) & (x < 0.495) & (y < 0.098) | (x > 0.345) & (x < 0.412 - 0.18 * (y - 0.098)) & (y < 0.19)
        clara = (lum > 0.42) | gravata
        base = np.median(lum[(lum > 0.08) & ~clara])
        a[..., :3] = np.where(clara[..., None], a[..., :3], cor * np.clip(0.45 + 0.55 * lum / base, 0.3, 1.12)[..., None])
    else:
        def extra(p):
            e = bpy.data.images.load(os.path.join(pasta, f'{nome}_{p}.png'))
            e.colorspace_settings.name = 'Non-Color'
            if tuple(e.size) != (w, h):
                e.scale(w, h)
            return pixels(e)
        ao, nor = extra('ao')[..., 0], extra('normal')[..., :3] * 2 - 1
        luz = np.clip(nor @ np.array([-0.35, 0.45, 0.82], dtype=np.float32), 0, 1) / 0.82
        a[..., :3] = cor * (np.clip(0.5 + 0.5 * ao, 0, 1) * np.clip(0.35 + 0.65 * luz, 0.4, 1.12))[..., None]
        a[..., 3] = 1
    gravar(img, a)
    for m in obj.data.materials:  # tecido opaco e sem brilho; o relevo já está na cor
        b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        for l in list(b.inputs['Alpha'].links) + list(b.inputs['Normal'].links):
            m.node_tree.links.remove(l)
        b.inputs['Alpha'].default_value = 1
        b.inputs['Roughness'].default_value = 0.85


# ---------- corpo ----------
macro = TS.get_default_macro_info_dict()
macro.update(F['corpo'])
macro['race'] = F['etnia']
body = HS.create_human(macro_detail_dict=macro)
body.name = ID
for alvo, peso in F.get('rosto', {}).items():
    # 'cheek/*-volume' vale para os dois lados; o nome evita confundir com as formas da fala
    pasta, nome = alvo.split('/')
    for n in ([nome.replace('*', l) for l in 'lr'] if '*' in nome else [nome]):
        TS.load_target(body, TS.target_full_path(n), weight=peso, name='forma_' + n)
bpy.context.view_layer.update()
rig = HS.add_builtin_rig(body, 'game_engine')


def add(kind, pasta, nome):
    return HS.add_mhclo_asset(os.path.join(DADOS, pasta, nome, nome + '.mhclo'), body, asset_type=kind, subdiv_levels=0,
                              material_type='MAKESKIN')


olhos = add('Eyes', 'eyes', 'high-poly')
add('Teeth', 'teeth', 'teeth_base')
add('Tongue', 'tongue', 'tongue01')
sobr = add('Eyebrows', 'eyebrows', F['sobrancelha'])
add('Eyelashes', 'eyelashes', F['cilios'])
cabelo = add('Hair', 'hair', F['cabelo'])
roupa = add('Clothes', 'clothes', F['roupa'])
blusa = add('Clothes', 'clothes', F['blusa']) if F.get('blusa') else None
HS.set_character_skin(os.path.join(DADOS, 'skins', F['pele'], F['pele'] + '.mhmat'), body, skin_type='MAKESKIN')
FS.load_targets(body, load_microsoft_visemes=False, load_meta_visemes=True, load_arkit_faceunits=True)
FS.interpolate_targets(body)
bpy.context.view_layer.update()

if not F.get('mechas'):
    tingir(cabelo, F['cor_cabelo'], F.get('contraste_cabelo', 1.0))
tingir(sobr, F.get('cor_sobrancelha', F['cor_cabelo']))
tecido(roupa, F['roupa'], F['cor_roupa'])
if blusa:
    tecido(blusa, F['blusa'], F['cor_blusa'])
    visual.canelado(imagem(blusa))
d = roupa.modifiers.new('Folga', 'DISPLACE')  # evita pele vazando
d.strength, d.mid_level = 0.003, 0
roupa.modifiers.move(len(roupa.modifiers) - 1, 0)


# ---------- visual sob medida: cabelo em mechas, camisa aberta ----------
_v = [o.matrix_world @ v.co for o in [olhos] for v in o.data.vertices]
OLHO = sum(_v, Vector()) / len(_v)
if F.get('mechas'):
    bpy.data.objects.remove(cabelo)
    cabelo = visual.cabelo(body, rig, OLHO, F['mechas'], imagem(body))
if F.get('iris'):
    visual.olhos(olhos, os.path.join(DADOS, 'eyes', 'materials', F['iris']))
if blusa:
    PESCOCO = rig.data.bones['neck_01'].head_local.z - .02
    visual.camisa_aberta(body, roupa, blusa, rig, PESCOCO)


# ---------- acessórios ----------
def mundo(o):
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = e.to_mesh()
    vs = [o.matrix_world @ v.co for v in me.vertices]
    e.to_mesh_clear()
    return vs


def oculos():
    """Armação arredondada, medida pelos olhos do próprio personagem."""
    vs = mundo(olhos)
    rosto, cab = U.tree(body), U.tree(cabelo)
    aro = U.mat('Oculos', F.get('cor_oculos', (0.035, 0.012, 0.010)), 0.25)
    lado = {s: [v for v in vs if v.x * s > 0] for s in (-1, 1)}
    c = {s: sum(l, Vector()) / len(l) for s, l in lado.items()}
    y = min(v.y for v in vs) - 0.013
    A, H, r = F.get('oculos_medida', (0.0255, 0.0200, 0.0019))
    pontos = []

    def tubo(nome, path, fechado=False):
        N, vv, ff = 8, [], []
        n = len(path)
        for i, p in enumerate(path):
            t = ((path[(i + 1) % n] if fechado or i < n - 1 else p) - (path[i - 1] if fechado or i else p)).normalized()
            u = t.cross(Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((0, 1, 0))).normalized()
            w = t.cross(u)
            vv += [tuple(p + (u * math.cos(2 * math.pi * k / N) + w * math.sin(2 * math.pi * k / N)) * r) for k in range(N)]
        for i in range(n if fechado else n - 1):
            for k in range(N):
                a, b = i * N + k, i * N + (k + 1) % N
                a2, b2 = ((i + 1) % n) * N + k, ((i + 1) % n) * N + (k + 1) % N
                ff.append((a, b, b2, a2))
        o = U.mesh(f'{ID}.oculos_{nome}', vv, ff, [aro], rig, sub=0)
        U.weights_bone(o, 'head')

    for s in (-1, 1):
        cx, cz = c[s].x + s * 0.0015, c[s].z - 0.002
        aroP = []
        for k in range(36):  # superelipse: redondo com cantos suaves
            a = 2 * math.pi * k / 36
            ca, sa = math.cos(a), math.sin(a)
            aroP.append(Vector((cx + A * math.copysign(abs(ca) ** 0.8, ca), y + 0.05 * max(0, s * ca) ** 2 * 0.12, cz + H * math.copysign(abs(sa) ** 0.8, sa))))
        tubo(f'aro{s}', aroP, True)
        # haste: do canto do aro até a orelha, por fora da cabeça
        z0 = cz + 0.008
        ini = Vector((cx + s * (A + 0.001), y + 0.006, z0))
        haste = [ini]
        for q in range(1, 9):
            yy = ini.y + 0.105 * q / 8
            hit = rosto.ray_cast(Vector((s * 0.2, yy, z0)), Vector((-s, 0, 0)))[0]
            haste.append(Vector((max(abs(ini.x), abs(hit.x) + 0.003 if hit else 0) * s, yy, z0 - 0.004 * q / 8)))
        tubo(f'haste{s}', haste)
        pontos.append(Vector((cx - s * A, y, cz + 0.004)))
    e, dd = pontos
    tubo('ponte', [e.lerp(dd, t) + Vector((0, -0.002 * math.sin(math.pi * t), 0.004 * math.sin(math.pi * t))) for t in [k / 6 for k in range(7)]])


topo = max(v.z for v in mundo(cabelo))  # sem contar o coque
if F.get('barba'):
    dentes = mundo(next(o for o in bpy.data.objects if 'teeth' in o.name))
    boca = (0, min(v.y for v in dentes), sum(v.z for v in dentes) / len(dentes))
    print('BOCA', boca)
    pelos.barba(body, rig, imagem(body), boca, F['barba'])
if F.get('coque'):
    pelos.coque(cabelo, (0, .050, topo + .001))
if F.get('oculos'):
    oculos()
if F.get('maquiagem'):
    dentes = mundo(next(o for o in bpy.data.objects if 'teeth' in o.name))
    visual.maquiagem(body, imagem(body), (0, min(v.y for v in dentes), sum(v.z for v in dentes) / len(dentes)), OLHO)
if F.get('joias'):
    visual.joias(body, blusa, rig, PESCOCO, OLHO)
if F.get('avental'):
    U.avental(roupa, rig, U.tree(roupa), nome=ID.upper(), cor=(0.105, 0.045, 0.018), largura=1.12)

for o in bpy.data.objects:
    if o.type == 'MESH' and o.parent is None:
        o.parent = rig
rig['topo'] = topo
print('TOPO', round(topo, 3), 'MESHES', [o.name for o in bpy.data.objects if o.type == 'MESH'])
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=OUT)

if PREVIA:
    import leo_common as C, leo_gestos as G
    G.usar(rig)
    for s in 'rl':
        for b, q in G.arm_pose(s, *G.REST[s]).items():
            rig.pose.bones[b].rotation_quaternion = q
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.data.shape_keys:
            for n, v in (('mouthSmileLeft', .55), ('mouthSmileRight', .5), ('cheekSquintLeft', .3), ('cheekSquintRight', .3)):
                if n in o.data.shape_keys.key_blocks:
                    o.data.shape_keys.key_blocks[n].value = v
    C.studio((620, 760))
    bpy.context.scene.view_settings.view_transform = 'Standard'
    C.camera((0, 0, topo - 0.30), 2.3, 62)
    bpy.context.scene.render.filepath = PREVIA
    bpy.ops.render.render(write_still=True)
    C.camera((0, 0, topo - 0.13), 1.2, 85, dx=.35)
    bpy.context.scene.render.filepath = PREVIA.replace('.png', '_rosto.png')
    bpy.ops.render.render(write_still=True)
