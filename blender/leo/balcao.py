"""Balcão da lanchonete com objetos, para a web.

  blender -b --python balcao.py -- <previa.png>                 só uma prévia
  blender -b --python balcao.py -- <previa.png> <balcao.glb>    grava a luz e exporta

A luz (sombras, reflexos) é gravada nas texturas vista pela câmera do app, que é
fixa; na web o balcão não gasta nenhuma luz. Medidas em metros; o Leo olha para -Y
e o tampo fica a 1,03 m (é onde as mãos dele encostam).
"""
import bpy, bmesh, math, os, sys, tempfile
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
PREVIEW, GLB = args[0], args[1] if len(args) > 1 else None
TOP = 1.03

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------- materiais ----------
def material(name, color=(1, 1, 1), rough=0.4, metal=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    return m, m.node_tree.nodes, m.node_tree.links, b


def wood():
    m, n, l, b = material('Madeira', rough=0.32, coat=0.35)
    co = n.new('ShaderNodeTexCoord')
    # tábuas no comprimento: cada uma com seu tom
    brick = n.new('ShaderNodeTexBrick')
    brick.offset = 0.37
    for k, v in {'Scale': 1, 'Brick Width': 0.9, 'Row Height': 0.075, 'Mortar Size': 0.0007, 'Mortar Smooth': 0.3}.items():
        brick.inputs[k].default_value = v
    brick.inputs['Color1'].default_value = (0.25, 0.25, 0.25, 1)
    brick.inputs['Color2'].default_value = (0.85, 0.85, 0.85, 1)
    brick.inputs['Mortar'].default_value = (0, 0, 0, 1)
    l.new(co.outputs['Object'], brick.inputs['Vector'])
    grain_map = n.new('ShaderNodeMapping')
    grain_map.inputs['Scale'].default_value = (1.6, 34, 34)
    l.new(co.outputs['Object'], grain_map.inputs['Vector'])
    offset = n.new('ShaderNodeVectorMath')
    l.new(grain_map.outputs[0], offset.inputs[0])
    l.new(brick.outputs['Color'], offset.inputs[1])
    grain = n.new('ShaderNodeTexNoise')
    grain.inputs['Scale'].default_value = 2.2
    grain.inputs['Detail'].default_value = 9
    grain.inputs['Distortion'].default_value = 0.6
    l.new(offset.outputs[0], grain.inputs['Vector'])
    mix = n.new('ShaderNodeMix')
    mix.inputs[0].default_value = 0.28
    l.new(grain.outputs[0], mix.inputs[2])
    l.new(brick.outputs['Color'], mix.inputs[3])
    ramp = n.new('ShaderNodeValToRGB')
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.28, (0.075, 0.032, 0.014, 1)
    e[1].position, e[1].color = 0.72, (0.36, 0.19, 0.088, 1)
    mid = e.new(0.5)
    mid.color = (0.2, 0.094, 0.04, 1)
    l.new(mix.outputs[0], ramp.inputs[0])
    seam = n.new('ShaderNodeMix')
    seam.data_type = 'RGBA'
    l.new(brick.outputs['Fac'], seam.inputs[0])
    l.new(ramp.outputs[0], seam.inputs[6])
    seam.inputs[7].default_value = (0.02, 0.01, 0.006, 1)
    l.new(seam.outputs[2], b.inputs['Base Color'])
    bump = n.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.12
    bump.inputs['Distance'].default_value = 0.002
    l.new(grain.outputs[0], bump.inputs['Height'])
    l.new(bump.outputs[0], b.inputs['Normal'])
    return m


def tiles():
    """Azulejo de metrô branco-acinzentado, sem cor."""
    m, n, l, b = material('Azulejo', rough=0.16, coat=0.4)
    co = n.new('ShaderNodeTexCoord')
    sep = n.new('ShaderNodeSeparateXYZ')
    com = n.new('ShaderNodeCombineXYZ')
    l.new(co.outputs['Object'], sep.inputs[0])
    l.new(sep.outputs['X'], com.inputs['X'])
    l.new(sep.outputs['Z'], com.inputs['Y'])
    brick = n.new('ShaderNodeTexBrick')
    for k, v in {'Scale': 1, 'Brick Width': 0.152, 'Row Height': 0.077, 'Mortar Size': 0.0022, 'Mortar Smooth': 0.6}.items():
        brick.inputs[k].default_value = v
    brick.inputs['Color1'].default_value = (0.66, 0.65, 0.63, 1)
    brick.inputs['Color2'].default_value = (0.78, 0.77, 0.75, 1)
    brick.inputs['Mortar'].default_value = (0.3, 0.29, 0.275, 1)
    l.new(com.outputs[0], brick.inputs['Vector'])
    l.new(brick.outputs['Color'], b.inputs['Base Color'])
    rough = n.new('ShaderNodeMapRange')
    rough.inputs['To Min'].default_value = 0.14
    rough.inputs['To Max'].default_value = 0.8
    l.new(brick.outputs['Fac'], rough.inputs[0])
    l.new(rough.outputs[0], b.inputs['Roughness'])
    wav = n.new('ShaderNodeTexNoise')  # esmalte levemente ondulado
    wav.inputs['Scale'].default_value = 14
    l.new(co.outputs['Object'], wav.inputs['Vector'])
    b1 = n.new('ShaderNodeBump')
    b1.inputs['Strength'].default_value = 0.12
    b1.inputs['Distance'].default_value = 0.01
    l.new(wav.outputs[0], b1.inputs['Height'])
    b2 = n.new('ShaderNodeBump')
    b2.invert = True
    b2.inputs['Strength'].default_value = 0.8
    b2.inputs['Distance'].default_value = 0.002
    l.new(brick.outputs['Fac'], b2.inputs['Height'])
    l.new(b1.outputs[0], b2.inputs['Normal'])
    l.new(b2.outputs[0], b.inputs['Normal'])
    return m


def noisy(name, c1, c2, scale, rough, bump=0.3):
    m, n, l, b = material(name, rough=rough)
    co = n.new('ShaderNodeTexCoord')
    t = n.new('ShaderNodeTexNoise')
    t.inputs['Scale'].default_value = scale
    t.inputs['Detail'].default_value = 6
    l.new(co.outputs['Object'], t.inputs['Vector'])
    r = n.new('ShaderNodeValToRGB')
    r.color_ramp.elements[0].position, r.color_ramp.elements[0].color = 0.35, (*c1, 1)
    r.color_ramp.elements[1].position, r.color_ramp.elements[1].color = 0.65, (*c2, 1)
    l.new(t.outputs[0], r.inputs[0])
    l.new(r.outputs[0], b.inputs['Base Color'])
    bp = n.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = bump
    bp.inputs['Distance'].default_value = 0.003
    l.new(t.outputs[0], bp.inputs['Height'])
    l.new(bp.outputs[0], b.inputs['Normal'])
    return m


simple = lambda *a, **k: material(*a, **k)[0]
WOOD, TILE = wood(), tiles()
STEEL = simple('Inox', (0.62, 0.62, 0.61), 0.22, 1)
CHROME = simple('Cromado', (0.8, 0.8, 0.8), 0.07, 1)
DARK = simple('Rodape', (0.03, 0.03, 0.03), 0.5)
KETCHUP = simple('Ketchup', (0.5, 0.012, 0.008), 0.3)
MUSTARD = simple('Mostarda', (0.75, 0.36, 0.01), 0.3)
CERAMIC = simple('Louca', (0.78, 0.76, 0.72), 0.12, coat=0.5)
PAPER = simple('Papel', (0.8, 0.79, 0.76), 0.9)
CARD = simple('Cardapio', (0.045, 0.045, 0.045), 0.6)
COFFEE = simple('Cafe', (0.03, 0.012, 0.005), 0.08)
SALT = simple('Sal', (0.8, 0.8, 0.78), 0.8)
PEPPER = noisy('Pimenta', (0.02, 0.018, 0.015), (0.12, 0.09, 0.07), 400, 0.8)
FROST = noisy('Cobertura', (0.05, 0.017, 0.008), (0.085, 0.03, 0.014), 45, 0.28, 0.5)
CRUMB = noisy('Massa', (0.055, 0.022, 0.01), (0.13, 0.055, 0.026), 160, 0.9, 0.8)
CREAM = simple('Creme', (0.8, 0.72, 0.58), 0.5)
CHERRY = simple('Cereja', (0.4, 0.006, 0.01), 0.1, coat=0.6)
STRAW = simple('Canudo', (0.75, 0.74, 0.7), 0.5)

BAKE = {'balcao': [], 'objetos': []}
GLASS = []


# ---------- formas ----------
def add(name, bm, mat, group='objetos', loc=(0, 0, 0), rot=0.0, smooth=35):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    o.location, o.rotation_euler.z = loc, rot
    scene.collection.objects.link(o)
    if mat:
        me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(smooth))
    if group:
        BAKE[group].append(o)
    return o


def box(name, size, mat, loc, bevel=0.004, seg=3, **k):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, verts=bm.verts, vec=size)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=seg, affect='EDGES', profile=0.5)
    return add(name, bm, mat, loc=loc, **k)


def lathe(name, profile, mat, loc, seg=36, angle=360, start=0, **k):
    """Gira um perfil [(raio, altura)] em volta do eixo Z."""
    bm = bmesh.new()
    steps = seg if angle == 360 else seg + 1
    rings = []
    for i in range(steps):
        a = math.radians(start + angle * i / seg)
        rings.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in profile])
    for i in range(seg):
        A, B = rings[i], rings[(i + 1) % steps]
        for j in range(len(profile) - 1):
            bm.faces.new((A[j], B[j], B[j + 1], A[j + 1]))
    if angle != 360:  # fecha o corte (fatia do bolo)
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1][::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return add(name, bm, mat, loc=loc, **k)


def tube(name, points, radius, mat, **k):
    c = bpy.data.curves.new(name, 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps = '3D', radius, 3, True
    s = c.splines.new('POLY')
    s.points.add(len(points) - 1)
    for p, q in zip(s.points, points):
        p.co = (*q, 1)
    o = bpy.data.objects.new(name, c)
    scene.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(o)
    bm = bmesh.new()
    bm.from_mesh(me)
    return add(name, bm, mat, **k)


def text(body, size, mat, loc, rot):
    c = bpy.data.curves.new(body, 'FONT')
    c.body, c.size, c.align_x, c.extrude = body, size, 'CENTER', 0.0002
    o = bpy.data.objects.new(body, c)
    o.location, o.rotation_euler = loc, rot
    scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.transform(o.matrix_world)
    bpy.data.objects.remove(o)
    bm = bmesh.new()
    bm.from_mesh(me)
    return add(body, bm, mat)


# ---------- balcão ----------
W = 2.6
FRONT = -0.80  # face do azulejo; o tampo avança até -0.90
B = dict(group='balcao')
box('tampo', (W, 0.68, 0.045), WOOD, (0, -0.56, TOP - 0.0225), bevel=0.014, seg=5, **B)
box('friso', (W, 0.012, 0.03), STEEL, (0, FRONT - 0.006, TOP - 0.062), bevel=0.003, **B)
box('parede', (W, 0.02, 0.86), TILE, (0, FRONT + 0.01, 0.56), bevel=0, **B)
box('rodape', (W, 0.016, 0.13), STEEL, (0, FRONT - 0.004, 0.065), bevel=0.004, **B)
tube('apoio_pe', [(-W / 2, FRONT - 0.13, 0.2), (W / 2, FRONT - 0.13, 0.2)], 0.019, CHROME, **B)
for x in (-0.9, -0.3, 0.3, 0.9):
    tube('suporte', [(x, FRONT, 0.2), (x, FRONT - 0.13, 0.2)], 0.011, CHROME, **B)

# ---------- objetos ----------
Z = TOP


def bottle(x, y, mat, h=0.15):
    lathe('bisnaga', [(0, 0), (0.026, 0), (0.0285, 0.004), (0.0285, h * 0.7), (0.027, h * 0.76), (0.019, h * 0.84),
                      (0.019, h * 0.87)], mat, (x, y, Z))
    lathe('bico', [(0.021, h * 0.86), (0.021, h * 0.93), (0.016, h * 0.96), (0.008, h * 1.0), (0.0035, h * 1.25),
                   (0, h * 1.25)], mat, (x, y, Z))


def shaker(x, y, fill):
    lathe('conteudo', [(0, 0.004), (0.0165, 0.004), (0.0155, 0.045), (0, 0.046)], fill, (x, y, Z), seg=24)
    lathe('tampa', [(0.018, 0.056), (0.0185, 0.066), (0.016, 0.076), (0.008, 0.082), (0, 0.083)], CHROME, (x, y, Z), seg=24)
    GLASS.append(lathe('vidro', [(0.019, 0), (0.0205, 0.003), (0.018, 0.056)], None, (x, y, Z), seg=24, group=None))


# porta-guardanapos cromado
nx, ny, nr = -0.315, -0.5, 0.18
box('porta_guardanapo', (0.1, 0.085, 0.135), CHROME, (nx, ny, Z + 0.0715), bevel=0.012, seg=5, rot=nr)
off = Vector((math.sin(nr), -math.cos(nr), 0))
box('abertura', (0.07, 0.004, 0.095), DARK, Vector((nx, ny, Z + 0.07)) + off * 0.0425, bevel=0.001, rot=nr)
box('guardanapo', (0.062, 0.008, 0.086), PAPER, Vector((nx, ny, Z + 0.07)) + off * 0.0445, bevel=0.002, rot=nr)
bottle(-0.365, -0.685, KETCHUP)
bottle(-0.295, -0.715, MUSTARD)
shaker(-0.232, -0.70, SALT)
shaker(-0.188, -0.735, PEPPER)

# campainha de balcão
lathe('campainha_base', [(0, 0), (0.037, 0), (0.037, 0.006), (0.03, 0.01), (0, 0.011)], DARK, (0.03, -0.76, Z))
lathe('campainha', [(0.034, 0.011), (0.033, 0.018), (0.027, 0.03), (0.016, 0.038), (0.005, 0.041), (0.005, 0.05),
                    (0.004, 0.053), (0, 0.054)], CHROME, (0.03, -0.76, Z))

# xícara de café com pires
cx, cy = 0.165, -0.73
lathe('pires', [(0, 0.004), (0.03, 0.004), (0.055, 0.012), (0.057, 0.0135), (0.055, 0.015), (0.03, 0.0075), (0, 0.0075)], CERAMIC, (cx, cy, Z))
lathe('xicara', [(0, 0.009), (0.02, 0.009), (0.028, 0.018), (0.035, 0.04), (0.037, 0.062), (0.0355, 0.063), (0.033, 0.04),
                 (0.026, 0.02), (0, 0.016)], CERAMIC, (cx, cy, Z))
lathe('cafe', [(0, 0.054), (0.0345, 0.054)], COFFEE, (cx, cy, Z))
tube('alca', [(cx + 0.033 + 0.02 * math.sin(math.pi * t / 10), cy, Z + 0.024 + 0.0028 * t) for t in range(11)], 0.0035, CERAMIC)

# bolo no pedestal, sob a redoma
kx, ky = 0.315, -0.6
lathe('pedestal', [(0, 0), (0.048, 0), (0.05, 0.004), (0.03, 0.012), (0.012, 0.025), (0.011, 0.05), (0.02, 0.062), (0.088, 0.068),
                   (0.092, 0.071), (0.088, 0.076), (0, 0.076)], CERAMIC, (kx, ky, Z), seg=48)
cz = Z + 0.0765
cut = dict(seg=40, angle=305, start=-62)  # falta uma fatia, virada para o cliente
lathe('bolo', [(0, 0), (0.0615, 0), (0.0615, 0.062), (0, 0.062)], CRUMB, (kx, ky, cz), **cut)
for h in (0.019, 0.04):
    lathe('recheio', [(0, h), (0.0622, h), (0.0622, h + 0.004), (0, h + 0.004)], CREAM, (kx, ky, cz), **cut)
lathe('cobertura', [(0.0624, 0), (0.0655, 0.002), (0.0655, 0.062), (0.062, 0.067), (0, 0.067), (0, 0.0622), (0.0624, 0.0622)], FROST,
      (kx, ky, cz), **cut)
for i in range(7):
    a = math.radians(-50 + i * 46)
    px, py = kx + 0.05 * math.cos(a), ky + 0.05 * math.sin(a)
    lathe('chantili', [(0, 0), (0.0095, 0), (0.0105, 0.004), (0.007, 0.008), (0.0075, 0.01), (0, 0.015)], CREAM, (px, py, cz + 0.067), seg=14)
    lathe('cereja', [(0, 0)] + [(0.0055 * math.sin(math.pi * t / 8), 0.0055 - 0.0055 * math.cos(math.pi * t / 8)) for t in range(1, 8)] + [(0, 0.011)],
          CHERRY, (px, py, cz + 0.079), seg=12)
R = 0.082
GLASS.append(lathe('redoma', [(R, 0.0), (R, 0.075)] + [(R * math.cos(t * math.pi / 20), 0.075 + 0.05 * math.sin(t * math.pi / 20)) for t in range(1, 11)],
                   None, (kx, ky, cz), seg=56, group=None))
lathe('puxador', [(0.004, 0.124), (0.005, 0.13), (0.011, 0.137), (0.011, 0.145), (0, 0.15)], CHROME, (kx, ky, cz), seg=24)

# mais para os lados (aparecem em telas largas): cardápio de pé, canudos e pratos
mx, my, tilt = -0.52, -0.62, math.radians(10)
menu = box('cardapio', (0.14, 0.006, 0.2), CARD, (mx, my, Z + 0.104), bevel=0.002)
menu.rotation_euler.x = -tilt
for body, size, h in (('MENU', 0.034, 0.155), ('COFFEE  $3', 0.013, 0.122), ('JUICE  $4', 0.013, 0.099), ('BURGER  $8', 0.013, 0.076), ('CAKE  $5', 0.013, 0.053)):
    text(body, size, PAPER, (mx, my - 0.0035 + (h - 0.104) * math.sin(tilt), Z + h), (math.pi / 2 - tilt, 0, 0))
sx, sy = 0.5, -0.62
for i in range(13):
    a = i * 2.4
    r = 0.007 * math.sqrt(i)
    lean = 0.018 * math.sqrt(i / 13)
    tube('canudo', [(sx + r * math.cos(a), sy + r * math.sin(a), Z + 0.006),
                    (sx + (r + lean) * math.cos(a), sy + (r + lean) * math.sin(a), Z + 0.2)], 0.0029, STRAW)
GLASS.append(lathe('copo', [(0.036, 0), (0.038, 0.004), (0.044, 0.12)], None, (sx, sy, Z), seg=36, group=None))
for i in range(6):
    lathe('prato', [(0, 0.002), (0.05, 0.002), (0.09, 0.013), (0.092, 0.0145), (0.088, 0.0155), (0.05, 0.005), (0, 0.005)], CERAMIC,
          (0.72, -0.55, Z + i * 0.0065), seg=40)

# ---------- câmera do app, luz e ambiente ----------
cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
scene.collection.objects.link(cam)
scene.camera = cam
cam.location = (0.14, -4.6, 1.52)
cam.rotation_euler = (Vector((0, 0, 1.05)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.sensor_fit, cam.data.angle = 'VERTICAL', math.radians(23)


def area(loc, target, size, power, color):
    d = bpy.data.lights.new('luz', 'AREA')
    d.shape, d.size, d.size_y, d.energy, d.color = 'RECTANGLE', size[0], size[1], power, color
    o = bpy.data.objects.new('luz', d)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(o)


area((-1.5, -2.4, 2.9), (0, -0.6, 0.9), (1.2, 0.8), 60, (1, 0.9, 0.78))    # principal, do mesmo lado da luz do Leo
area((2.2, -2.6, 2.0), (0, -0.7, 0.7), (1.4, 1.4), 40, (0.85, 0.92, 1))     # janela
area((0.3, 0.5, 2.6), (0, -0.6, 1.0), (2.2, 0.35), 32, (1, 0.8, 0.6))       # luminária atrás
world = bpy.data.worlds.new('mundo')
scene.world = world
world.use_nodes = True
wn, wl = world.node_tree.nodes, world.node_tree.links
bg = wn['Background']
tc, sp, ramp = wn.new('ShaderNodeTexCoord'), wn.new('ShaderNodeSeparateXYZ'), wn.new('ShaderNodeValToRGB')
mr = wn.new('ShaderNodeMapRange')
mr.inputs['From Min'].default_value = -1
wl.new(tc.outputs['Generated'], sp.inputs[0])
wl.new(sp.outputs['Z'], mr.inputs[0])
wl.new(mr.outputs[0], ramp.inputs[0])
els = ramp.color_ramp.elements
els[0].position, els[0].color = 0.0, (0.10, 0.075, 0.06, 1)
els[1].position, els[1].color = 1.0, (0.55, 0.45, 0.36, 1)
for pos, col in ((0.46, (0.14, 0.1, 0.08, 1)), (0.52, (0.42, 0.34, 0.28, 1)), (0.62, (0.16, 0.12, 0.1, 1)), (0.75, (0.6, 0.5, 0.4, 1))):
    els.new(pos).color = col
wl.new(ramp.outputs[0], bg.inputs[0])
bg.inputs[1].default_value = 0.75

scene.render.engine = 'CYCLES'
scene.cycles.samples = 64
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x, scene.render.resolution_y = 1100, 1100

# vidro da prévia (na web ele vira transparência por vértice)
gm, gn, gl, gb = material('VidroPrevia', (1, 1, 1), 0.02)
gb.inputs['Transmission Weight'].default_value = 1
gb.inputs['IOR'].default_value = 1.1
for o in GLASS:
    o.data.materials.append(gm)
    o.visible_shadow = False


def vertex_glass(o):
    """Vidro sem custo: branco quase invisível no centro e mais forte nas bordas."""
    o.data.materials.clear()
    layer = o.data.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    mw = o.matrix_world
    key = Vector((-0.6, -0.75, 0.5)).normalized()
    for v, d in zip(o.data.vertices, layer.data):
        p, n = mw @ v.co, (mw.to_3x3() @ v.normal).normalized()
        view = (cam.location - p).normalized()
        facing = n.dot(view)
        half = max(0, n.dot((view + key).normalized()))
        alpha = 0.05 + 0.5 * (1 - abs(facing)) ** 3 + (0.55 * half ** 60 if facing > 0 else 0)
        d.color = (1, 0.98, 0.95, min(0.8, alpha if facing > 0 else alpha * 0.4))


def bake(group, objs, size):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    # o join muda o espaço "Object" das texturas: aplica tudo na origem antes
    bpy.ops.object.join()
    o = objs[0]
    o.name = o.data.name = group
    for uv in list(o.data.uv_layers):
        o.data.uv_layers.remove(uv)
    o.data.uv_layers.new(name='UV')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.002, area_weight=0.0)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.003, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new(group, size, size, alpha=False)
    for m in o.data.materials:
        node = m.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = img
        m.node_tree.nodes.active = node
    scene.cycles.samples = 160
    scene.render.bake.view_from = 'ACTIVE_CAMERA'
    scene.render.bake.margin = 6
    bpy.ops.object.bake(type='COMBINED')
    return o, img


def finish(o, img):
    img.filepath_raw = os.path.join(tempfile.mkdtemp(), img.name + '.png')
    img.file_format = 'PNG'
    img.save()
    o.data.materials.clear()
    m, n, l, b = material(o.name)
    t = n.new('ShaderNodeTexImage')
    t.image = img
    l.new(t.outputs[0], b.inputs['Base Color'])
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.material_index = 0


# aplica as posições: as texturas procedurais usam coordenadas do objeto
bpy.ops.object.select_all(action='DESELECT')
for o in BAKE['balcao'] + BAKE['objetos'] + GLASS:
    o.select_set(True)
bpy.context.view_layer.objects.active = BAKE['balcao'][0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

scene.render.filepath = PREVIEW
bpy.ops.render.render(write_still=True)
print('OK previa')

if GLB:
    for o in GLASS:
        o.hide_render = True
    baked = [bake(g, objs, 2048) for g, objs in BAKE.items()]
    for o, img in baked:
        finish(o, img)
    for o in GLASS:
        vertex_glass(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in [b[0] for b in baked] + GLASS:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=GLB, use_selection=True, export_image_format='WEBP', export_image_quality=82,
                              export_vertex_color='ACTIVE', export_normals=False, export_apply=True)
    tris = sum(len(p.vertices) - 2 for o in scene.objects if o.type == 'MESH' for p in o.data.polygons)
    print('OK glb', os.path.getsize(GLB), 'bytes', tris, 'tris')
