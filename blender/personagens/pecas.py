"""Materiais e formas usados em moveis.py e ambientes.py."""
import bpy, bmesh, math, os
from mathutils import Vector

GRUPO = 'objetos'
PECAS = {}


def cor(r, g, b):
    """sRGB 0-255 -> linear."""
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return tuple(f(c / 255) for c in (r, g, b))


def material(nome, c=(1, 1, 1), rough=.5, metal=0., coat=0., luz=0.):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    if luz:
        b.inputs['Emission Color'].default_value = (*c, 1)
        b.inputs['Emission Strength'].default_value = luz
    return m


def ruido(nome, c1, c2, escala, rough=.6, relevo=.2, estica=(1, 1, 1), coat=0.):
    """Duas cores misturadas: madeira (esticada), tecido, folha, pedra."""
    m = material(nome, rough=rough, coat=coat)
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    co, mp, t, r, bp = (n.new(f'ShaderNode{k}') for k in ('TexCoord', 'Mapping', 'TexNoise', 'ValToRGB', 'Bump'))
    mp.inputs['Scale'].default_value = estica
    t.inputs['Scale'].default_value = escala
    t.inputs['Detail'].default_value = 7
    r.color_ramp.elements[0].position, r.color_ramp.elements[0].color = .32, (*c1, 1)
    r.color_ramp.elements[1].position, r.color_ramp.elements[1].color = .68, (*c2, 1)
    l.new(co.outputs['Object'], mp.inputs[0])
    l.new(mp.outputs[0], t.inputs['Vector'])
    l.new(t.outputs[0], r.inputs[0])
    l.new(r.outputs[0], b.inputs['Base Color'])
    bp.inputs['Strength'].default_value = relevo
    bp.inputs['Distance'].default_value = .002
    l.new(t.outputs[0], bp.inputs['Height'])
    l.new(bp.outputs[0], b.inputs['Normal'])
    return m


def tijolo(nome, c1, c2, junta):
    m = material(nome, rough=.9)
    n, l = m.node_tree.nodes, m.node_tree.links
    co, sep, com, t = (n.new(f'ShaderNode{k}') for k in ('TexCoord', 'SeparateXYZ', 'CombineXYZ', 'TexBrick'))
    for k, v in {'Scale': 1, 'Brick Width': .24, 'Row Height': .08, 'Mortar Size': .006, 'Color1': (*c1, 1), 'Color2': (*c2, 1), 'Mortar': (*junta, 1)}.items():
        t.inputs[k].default_value = v
    l.new(co.outputs['Object'], sep.inputs[0])
    l.new(sep.outputs['X'], com.inputs['X'])
    l.new(sep.outputs['Z'], com.inputs['Y'])
    l.new(com.outputs[0], t.inputs['Vector'])
    l.new(t.outputs['Color'], n['Principled BSDF'].inputs['Base Color'])
    return m


def objeto(nome, bm, mat, loc=(0, 0, 0), rot=(0, 0, 0), grupo=None, liso=35):
    me = bpy.data.meshes.new(nome)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(nome, me)
    o.location, o.rotation_euler = loc, rot
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(liso))
    PECAS.setdefault(grupo or GRUPO, []).append(o)
    return o


def caixa(nome, dim, mat, loc, bevel=.003, seg=3, rot=(0, 0, 0), **k):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, verts=bm.verts, vec=dim)
    bevel = min(bevel, min(dim) * .3)  # em peças finas, o chanfro grande vira as faces do avesso
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, affect='EDGES', profile=.5)
    return objeto(nome, bm, mat, loc, rot, **k)


def torno(nome, perfil, mat, loc, seg=32, rot=(0, 0, 0), **k):
    """Gira um perfil [(raio, altura)] em volta do eixo Z."""
    bm = bmesh.new()
    aneis = [[bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for r, z in perfil] for i in range(seg)]
    for i in range(seg):
        A, B = aneis[i], aneis[(i + 1) % seg]
        for j in range(len(perfil) - 1):
            bm.faces.new((A[j], B[j], B[j + 1], A[j + 1]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return objeto(nome, bm, mat, loc, rot, **k)


def _curva(nome, c, mat, **k):
    o = bpy.data.objects.new(nome, c)
    bpy.context.scene.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    bm = bmesh.new()
    bm.from_mesh(me)
    return objeto(nome, bm, mat, **k)


def tubo(nome, pontos, raio, mat, **k):
    c = bpy.data.curves.new(nome, 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps = '3D', raio, 2, True
    s = c.splines.new('POLY')
    s.points.add(len(pontos) - 1)
    for p, q in zip(s.points, pontos):
        p.co = (*q, 1)
    return _curva(nome, c, mat, **k)


def texto(corpo, tam, mat, loc, rot=(math.pi / 2, 0, 0), alto=.0003, fonte=None, alinha='CENTER', **k):
    c = bpy.data.curves.new(corpo, 'FONT')
    c.body, c.size, c.align_x, c.align_y, c.extrude = corpo, tam, alinha, 'CENTER', alto
    if fonte:
        c.font = bpy.data.fonts.load(os.path.join('C:/Windows/Fonts', fonte), check_existing=True)
    return _curva(corpo, c, mat, loc=loc, rot=rot, **k)


def rosa(poe, tam, mat, traco=.010):
    """Marca da Emma: uma rosa de linhas e um R cursivo. `poe(u, v)` leva o desenho à superfície."""
    def linha(pts):
        tubo('rosa', [poe(u * tam, v * tam) for u, v in pts], traco * tam, mat)
    c = (.0, .27)
    linha([(c[0] + (.015 + .0105 * k) * math.cos(.62 * k) * .9, c[1] + .03 + (.012 + .0085 * k) * math.sin(.62 * k)) for k in range(15)])
    for g, r, abre, dx, dy in ((205, .19, 80, 0, .02), (335, .19, 80, 0, .02), (270, .20, 75, 0, .02), (150, .23, 62, 0, .0), (30, .23, 62, 0, .0),
                               (232, .27, 48, 0, .03), (308, .27, 48, 0, .03), (90, .17, 70, 0, .04)):
        pts = []
        for k in range(17):
            q = k / 8 - 1
            a = math.radians(g + abre * q)
            rr = 1.14 * r * (1 - .30 * abs(q) ** 2.5) + .012 * math.cos(3 * math.pi * q)
            pts.append((c[0] + dx + rr * math.cos(a), c[1] + dy + rr * math.sin(a) * .88))
        linha(pts)
    # R: haste, barriga e perna que termina num arabesco
    linha([(-.02 - .10 * t - .03 * math.sin(math.pi * t), -.04 - .44 * t) for t in [k / 10 for k in range(11)]])
    linha([(-.17 + .10 * math.sin(math.pi * t) - .12 * t, -.13 - .16 * t) for t in [k / 8 for k in range(9)]])
    linha([(-.10 + .28 * math.sin(math.pi * t ** .8), -.05 - .21 * t + .03 * math.sin(math.pi * t)) for t in [k / 14 for k in range(15)]])
    linha([(-.07 + .36 * t, -.26 - .24 * math.sin(math.pi * .5 * min(1, t * 1.25)) + .10 * max(0, t - .72) / .28) for t in [k / 14 for k in range(15)]])


def folha(nome, base, ponta, larg, mat, cai=.3, **k):
    """Folha curva da base à ponta."""
    base, ponta = Vector(base), Vector(ponta)
    d = ponta - base
    lado = d.cross(Vector((0, 0, 1)))
    lado = lado.normalized() if lado.length > 1e-4 else Vector((1, 0, 0))
    bm = bmesh.new()
    N, linhas = 7, []
    for i in range(N + 1):
        t = i / N
        c = base + d * t + Vector((0, 0, cai * d.length * (math.sin(math.pi * t * .9) * .6)))
        w = larg * math.sin(math.pi * min(.999, t * .93 + .06)) ** .8
        linhas.append([bm.verts.new(c + lado * w * s + Vector((0, 0, abs(s) * w * .35))) for s in (-1, 0, 1)])
    for a, b in zip(linhas, linhas[1:]):
        for j in range(2):
            bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
    return objeto(nome, bm, mat, **k)


def planta(x, y, z, alt, n, mat_folha, mat_vaso, raio=.05, larg=.018, abre=.6, semente=1):
    torno('vaso', [(0, 0), (raio * .72, 0), (raio * .95, raio * 1.5), (raio, raio * 1.55), (raio * .9, raio * 1.55), (raio * .85, raio * 1.35), (0, raio * 1.35)],
          mat_vaso, (x, y, z))
    for i in range(n):
        a = i * 2.399 + semente
        r = abre * alt * (.35 + .65 * ((i * 7 + semente) % 10) / 10)
        h = alt * (1 - .45 * r / (abre * alt)) * (.75 + .25 * ((i * 3) % 5) / 5)
        folha('folha', (x + .012 * math.cos(a), y + .012 * math.sin(a), z + raio * 1.35),
              (x + r * math.cos(a), y + r * math.sin(a), z + raio * 1.35 + h), larg, mat_folha)


def area(loc, alvo, dim, watts, c):
    d = bpy.data.lights.new('luz', 'AREA')
    d.shape, d.size, d.size_y, d.energy, d.color = 'RECTANGLE', dim[0], dim[1], watts, c
    o = bpy.data.objects.new('luz', d)
    o.location = loc
    o.rotation_euler = (Vector(alvo) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def cena(mundo=(.5, .5, .5), forca=.6, amostras=64):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    PECAS.clear()
    sc = bpy.context.scene
    w = bpy.data.worlds.new('mundo')
    sc.world = w
    w.use_nodes = True
    bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
    bg.inputs[0].default_value = (*mundo, 1)
    bg.inputs[1].default_value = forca
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = int(os.environ.get("AMOSTRAS", amostras))
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.sensor_fit, cam.data.angle = 'VERTICAL', math.radians(23)  # a mesma lente do app
    return sc, cam
