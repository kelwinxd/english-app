"""Mesa (ou balcão) de cada ocasião, com a luz gravada na textura.

  blender -b --python moveis.py -- <entrevista|vendas|marketing|bar> <previa.png> [saida.glb]

A luz é gravada vista pela câmera do app, que é fixa; na web o móvel não gasta
nenhuma luz. A altura do tampo é a MESA impressa por exportar.py.
"""
import bpy, math, os, sys, tempfile
from mathutils import Euler, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pecas as P
from pecas import area, caixa, cor, folha, material, planta, ruido, texto, torno, tubo

a = sys.argv[sys.argv.index('--') + 1:]
qual, PREVIA, GLB = a[0], a[1], a[2] if len(a) > 2 else None
MESA = {'entrevista': 1.078, 'vendas': 1.059, 'marketing': .953, 'bar': 1.145}[qual]
OMBRO = {'entrevista': 1.516, 'vendas': 1.496, 'marketing': 1.331, 'bar': 1.505}[qual]
sc, cam = P.cena({'bar': cor(92, 72, 58), 'marketing': cor(222, 196, 180)}.get(qual, cor(196, 198, 202)), .75, 48)
cam.location = (.14, -4.6, 1.52)
cam.rotation_euler = (Vector((0, 0, MESA + .05)) - cam.location).to_track_quat('-Z', 'Y').to_euler()

Z = MESA
nogueira = ruido('nogueira', cor(74, 44, 26), cor(128, 82, 50), 4, .35, .1, (1.2, 9, 9), .3)
carvalho = ruido('carvalho', cor(170, 126, 82), cor(214, 172, 122), 4, .45, .1, (1.2, 9, 9), .1)
branco = material('branco', cor(238, 236, 231), .45)
preto = material('preto', cor(26, 26, 29), .45)
grafite = material('grafite', cor(66, 70, 76), .6)
aluminio = material('aluminio', cor(196, 199, 204), .3, .85)
papel = material('papel', cor(246, 245, 240), .9)
tinta = material('tinta', cor(70, 76, 88), .9)
verde = ruido('verde', cor(40, 92, 48), cor(96, 150, 74), 30, .5)
latao = material('latao', cor(214, 168, 88), .22, 1)
cafe = material('cafe', cor(48, 26, 14), .1)


def mesa(tampo, frente, larg=2.6, esp=.045):
    caixa('tampo', (larg, .72, esp), tampo, (0, -.60, Z - esp / 2), .008, 4, grupo='movel')
    caixa('frente', (larg - .1, .03, Z - .03), frente, (0, -.84, (Z - .03) / 2), .002, grupo='movel')


def cadeira(mat, alto=.62, larg=.50):
    """Encosto atrás do personagem: é o que mostra que ele está sentado."""
    caixa('encosto', (larg, .075, alto), mat, (0, .235, OMBRO + .06 - alto / 2), .035, 5, rot=(-.10, 0, 0), grupo='movel')


def caneca(x, y, mat, ang=0, h=.095, r=.040, liquido=True):
    torno('caneca', [(0, 0), (r * .92, 0), (r, .006), (r, h), (r * .92, h), (r * .9, .012), (0, .012)], mat, (x, y, Z))
    ca, sa = math.cos(ang), math.sin(ang)
    tubo('alca', [(x + ca * (r + .024 * math.sin(math.pi * t / 8)), y + sa * (r + .024 * math.sin(math.pi * t / 8)), Z + h * (.2 + .6 * t / 8)) for t in range(9)], .0055, mat)
    if liquido:
        torno('cafe', [(0, h * .84), (r * .92, h * .84), (r * .92, h * .86), (0, h * .86)], cafe, (x, y, Z))


def folha_a4(x, y, rz, z=0., linhas=9, titulo=None):
    caixa('folha', (.21, .297, .0012), papel, (x, y, Z + z + .0008), 0, rot=(0, 0, rz))
    ca, sa = math.cos(rz), math.sin(rz)
    p = lambda u, v: (x + u * ca - v * sa, y + u * sa + v * ca, Z + z + .0017)
    for k in range(linhas):
        w = .15 * (1 if k % 4 else .6)
        caixa('linha', (w, .0045, .0004), tinta, p(-.08 + w / 2, .09 - .021 * k), 0, rot=(0, 0, rz))
    if titulo:
        texto(titulo, .019, preto, p(-.03, .118), (0, 0, rz))


def notebook(x, y, rz, casco, marca=None, abre=108):
    """Aberto para o personagem: quem olha vê as costas da tela."""
    ca, sa = math.cos(rz), math.sin(rz)
    caixa('base', (.31, .215, .014), casco, (x, y, Z + .007), .004, rot=(0, 0, rz))
    t = math.radians(abre - 90)
    h, dy = .205, -.1075
    c = Vector((0, dy - math.sin(t) * h / 2, .014 + math.cos(t) * h / 2))
    m = Vector((x + c.x * ca - c.y * sa, y + c.x * sa + c.y * ca, Z + c.z))
    caixa('tampa', (.31, .007, h), casco, m, .003, rot=(t, 0, rz))
    if marca:
        n = Vector((sa * math.cos(t), -ca * math.cos(t), -math.sin(t))) * .0042
        marca(m + n, (math.pi / 2 + t, 0, rz))


if qual == 'entrevista':
    mesa(nogueira, nogueira)
    cadeira(ruido('couro', cor(28, 28, 32), cor(44, 44, 50), 60, .5, .3))
    # prancheta com o currículo, embaixo da mão que escreve
    caixa('prancheta', (.235, .325, .004), nogueira, (-.17, -.52, Z + .002), .001, rot=(0, 0, .1))
    folha_a4(-.17, -.525, .1, .004, titulo='RESUME')
    folha_a4(.36, -.56, -.25)
    caneca(.20, -.74, branco, .4)
    torno('porta_copo', [(0, 0), (.055, 0), (.055, .004), (0, .004)], preto, (.20, -.74, Z - .0005))
    caixa('placa', (.23, .05, .05), preto, (-.24, -.80, Z + .025), .004)
    texto('DANIEL REED', .026, latao, (-.24, -.8262, Z + .026), alto=.0006)
    planta(.40, -.76, Z, .13, 16, verde, branco, .042, .014, .8)
    caixa('caderno', (.15, .21, .016), material('caderno', cor(40, 62, 96), .7), (-.50, -.55, Z + .008), .003, rot=(0, 0, -.12))
    # luminária
    torno('lum_base', [(0, 0), (.07, 0), (.07, .012), (.012, .018), (0, .018)], latao, (.68, -.55, Z))
    tubo('lum_haste', [(.68, -.55, Z), (.69, -.55, Z + .22), (.63, -.57, Z + .38)], .006, latao)
    torno('lum_cupula', [(.02, .07), (.045, .06), (.075, 0), (.072, 0), (.042, .055), (0, .06)], preto, (.61, -.58, Z + .33), rot=(0, .3, 0))
elif qual == 'vendas':
    mesa(branco, carvalho)
    cadeira(ruido('malha', cor(52, 72, 104), cor(66, 90, 126), 90, .9))
    azul, azul2, laranja = (material(n, cor(*c), .6) for n, c in (('a', (36, 92, 170)), ('b', (120, 170, 226)), ('l', (236, 122, 44))))
    # tablet de pé mostrando o gráfico para o cliente
    t = .35
    caixa('tablet', (.25, .009, .18), preto, (.27, -.72, Z + .088), .004, rot=(-t, 0, .18))
    base = Vector((.27, -.72, Z + .088))
    R = Vector((math.cos(.18), math.sin(.18), 0))
    U = Vector((-math.sin(.18) * math.sin(t), math.cos(.18) * math.sin(t), math.cos(t)))
    N = R.cross(U).normalized()
    N = N if N.y < 0 else -N
    caixa('tela', (.232, .001, .162), papel, base + N * .0048, 0, rot=(-t, 0, .18))
    for k, h in enumerate((.03, .045, .04, .065, .085, .11)):
        caixa('barra', (.022, .001, h), azul if k == 5 else azul2, base + N * .0056 + R * (-.085 + .034 * k) + U * (-.065 + h / 2), 0, rot=(-t, 0, .18))
    caixa('apoio', (.16, .07, .012), grafite, (.275, -.695, Z + .006), .003, rot=(0, 0, .18))
    # contrato, calculadora, café e cartões
    folha_a4(-.13, -.60, .06, titulo='CONTRACT')
    tubo('caneta', [(-.02, -.70, Z + .006), (.03, -.58, Z + .006)], .0045, azul)
    caixa('calculadora', (.085, .14, .014), grafite, (-.35, -.62, Z + .007), .004, rot=(0, 0, .2))
    caixa('visor', (.068, .028, .001), material('visor', cor(176, 196, 176), .3), (-.36, -.578, Z + .0146), 0, rot=(0, 0, .2))
    for i in range(4):
        for j in range(4):
            u, v = -.0255 + .017 * i, .012 - .019 * j
            caixa('tecla', (.012, .012, .003), laranja if i == 3 else branco, (-.35 + u * math.cos(.2) - v * math.sin(.2), -.62 + u * math.sin(.2) + v * math.cos(.2), Z + .015), .001, 1, rot=(0, 0, .2))
    kraft = material('kraft', cor(188, 146, 100), .9)
    torno('copo_cafe', [(0, 0), (.030, 0), (.040, .115), (0, .115)], branco, (-.44, -.77, Z))
    torno('luva', [(.030, .03), (.0335, .03), (.0385, .085), (.030, .085)], kraft, (-.44, -.77, Z))
    torno('tampa_cafe', [(.042, .113), (.042, .121), (.036, .128), (0, .128)], preto, (-.44, -.77, Z))
    for k in range(5):
        caixa('cartao', (.085, .05, .0014), branco if k < 4 else azul, (.05 + .001 * k, -.84, Z + .0008 + .0015 * k), 0, rot=(0, 0, .04 * k))
    caixa('caixa_produto', (.15, .11, .17), azul, (.60, -.62, Z + .085), .003, rot=(0, 0, -.25))
    caixa('faixa', (.152, .112, .035), laranja, (.60, -.62, Z + .10), .003, rot=(0, 0, -.25))
    caixa('telefone', (.075, .155, .008), preto, (-.60, -.60, Z + .004), .003, rot=(0, 0, .15))
elif qual == 'marketing':
    madeira = ruido('madeira', cor(158, 106, 66), cor(204, 150, 102), 4, .4, .1, (1.2, 9, 9), .15)
    vinho, creme, rosado = material('vinho', cor(112, 20, 42), .32, coat=.3), material('creme', cor(240, 226, 206), .85), material('rosado', cor(244, 164, 178), .85)
    dourado, casco = material('dourado', cor(214, 162, 122), .45), material('casco', cor(66, 62, 66), .42, .35)
    mesa(madeira, madeira)
    cadeira(ruido('tela', cor(26, 25, 27), cor(46, 44, 47), 90, .85), .56, .46)

    def marca(c, rot):
        R = Euler(rot).to_matrix()
        P.rosa(lambda u, v: c + R @ Vector((u, v, 0)), .105, dourado)
    notebook(.215, -.56, .33, casco, marca, 104)

    # caneca com a mesma marca, enrolada na curva
    cx, cy, r, h = -.225, -.76, .046, .112
    caneca(cx, cy, vinho, 2.75, h, r)
    P.rosa(lambda u, v: Vector((cx + (r + .0006) * math.sin(u / r), cy - (r + .0006) * math.cos(u / r), Z + .054 + v)), .086, dourado)

    # livros empilhados
    z = Z
    for w, p, e, capa, g in ((.25, .18, .030, creme, .10), (.23, .17, .034, vinho, -.06), (.21, .155, .026, vinho, .16)):
        caixa('miolo', (w - .008, p - .006, e - .006), papel, (-.43, -.70, z + e / 2), .001, 1, rot=(0, 0, g))
        for q in (.0015, e - .0015):
            caixa('capa', (w, p, .003), capa, (-.43, -.70, z + q), .001, 1, rot=(0, 0, g))
        z += e
    # caderno com caneta e bloquinho
    caixa('caderno', (.135, .185, .012), vinho, (-.055, -.80, Z + .006), .003, rot=(0, 0, -.22))
    caixa('elastico', (.006, .186, .0126), dourado, (-.005, -.811, Z + .0064), .001, 1, rot=(0, 0, -.22))
    tubo('caneta', [(-.10, -.85, Z + .0165), (-.035, -.735, Z + .0165)], .0042, dourado)
    for k in range(3):
        caixa('bloco', (.07, .07, .004), rosado, (.065, -.865, Z + .002 + .004 * k), 0, rot=(0, 0, .12 + .05 * k))
    planta(.60, -.60, Z, .22, 22, verde, vinho, .055, .026, .8)
else:
    # balcão alto: o tampo fica na frente e esconde as mãos que preparam a bebida
    y0, y1 = -.98, -.60
    caixa('tampo', (2.7, y1 - y0, .055), nogueira, (0, (y0 + y1) / 2, Z - .0275), .016, 5, grupo='movel')
    caixa('frente', (2.6, .05, Z - .06), nogueira, (0, -.80, (Z - .06) / 2), .002, grupo='movel')
    caixa('fundo', (2.6, .02, .26), preto, (0, y1 - .015, Z - .185), .002, grupo='movel')
    for x in range(-3, 4):
        caixa('almofada', (.34, .02, .72), nogueira, (x * .4, -.832, .56), .012, grupo='movel')
    tubo('barra_latao', [(-1.35, y0 - .035, Z - .075), (1.35, y0 - .035, Z - .075)], .014, latao, grupo='movel')
    # torres de chope
    for x, m in ((-.44, material('verm', cor(150, 34, 30), .4)), (-.35, material('verd', cor(34, 84, 56), .4))):
        torno('torre', [(0, 0), (.03, 0), (.03, .008), (.017, .014), (.017, .17), (.022, .185), (0, .195)], latao, (x, -.70, Z))
        tubo('bico', [(x, -.70, Z + .15), (x, -.745, Z + .15), (x, -.758, Z + .125)], .007, latao)
        torno('manopla', [(0, .195), (.008, .195), (.014, .23), (.016, .30), (.009, .325), (0, .327)], m, (x, -.70, Z), 20)
    # porta-copos com copo de cerveja, tigela de limões, guardanapos e azeitonas
    kraft = material('kraft', cor(196, 160, 116), .9)
    torno('bolacha', [(0, 0), (.05, 0), (.05, .004), (0, .004)], kraft, (.02, -.86, Z), 40)
    texto('OWL', .026, preto, (.02, -.86, Z + .0045), (0, 0, 0))
    limao = ruido('limao', cor(226, 190, 40), cor(244, 214, 70), 80, .4, .3)
    lima = ruido('lima', cor(84, 138, 38), cor(120, 172, 60), 80, .4, .3)
    torno('tigela', [(0, 0), (.035, 0), (.05, .02), (.078, .055), (.074, .055), (.046, .024), (0, .012)], branco, (.33, -.78, Z), 40)
    for k, (dx, dy, dz) in enumerate(((0, .0, .045), (.036, .012, .052), (-.034, .014, .052), (.006, -.036, .054), (.004, .038, .056), (.002, .002, .092))):
        torno('fruta', [(0, -.03), (.012, -.026), (.024, -.013), (.027, 0), (.024, .013), (.012, .026), (0, .031)], limao if k % 2 else lima,
              (.33 + dx, -.78 + dy, Z + dz), 18, (1.2 + k, .5 * k, 0))
    for k in range(9):
        caixa('guardanapo', (.115, .115, .0026), papel, (-.19 + .001 * (k % 3), -.82, Z + .0014 + .0027 * k), 0, rot=(0, 0, .12 + .015 * (k % 4)))
    for x, c, h in ((.52, (108, 48, 18), .28), (.62, (28, 72, 40), .30), (-.62, (170, 104, 30), .27)):
        g, r = material('garrafa', cor(*c), .08, coat=.8), .036
        torno('garrafa', [(0, 0), (r, 0), (r, h * .55), (r * .85, h * .66), (.012, h * .78), (.012, h * .95), (.016, h * .95), (.016, h), (0, h)], g, (x, -.72, Z), 28)
        torno('rotulo', [(r * .9, h * .16), (r + .0008, h * .16), (r + .0008, h * .44), (r * .9, h * .44)], papel, (x, -.72, Z), 28)

# ---------- luz ----------
if qual == 'bar':
    area((-1.2, -2.2, 2.7), (0, -.75, 1), (.9, .7), 46, (1, .80, .58))
    area((1.8, -2.2, 2.1), (0, -.75, .9), (1.2, 1.2), 22, (1, .86, .72))
    area((0, .9, 2.5), (0, -.7, 1.1), (2.4, .4), 40, (1, .70, .42))
elif qual == 'marketing':
    area((-1.4, -2.3, 2.8), (0, -.6, .9), (1.2, .8), 50, (1, .87, .74))
    area((2.0, -2.6, 2.0), (0, -.7, .8), (1.4, 1.4), 26, (1, .90, .86))
    area((0, .7, 2.6), (0, -.6, 1), (2.2, .5), 28, (1, .82, .66))
else:
    area((-1.5, -2.4, 2.9), (0, -.6, .9), (1.2, .8), 52, (1, .95, .88))
    area((2.2, -2.6, 2.0), (0, -.7, .7), (1.4, 1.4), 32, (.90, .95, 1))
    area((.3, .7, 2.7), (0, -.6, 1), (2.2, .5), 26, (1, .95, .9))


def gravar(grupo, objs, tam):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = objs[0]
    o.name = o.data.name = grupo
    for uv in list(o.data.uv_layers):
        o.data.uv_layers.remove(uv)
    o.data.uv_layers.new(name='UV')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.002, area_weight=0)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=.003, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    img = bpy.data.images.new(grupo, tam, tam, alpha=False)
    for m in o.data.materials:
        node = m.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = img
        m.node_tree.nodes.active = node
    sc.cycles.samples = 48 if grupo == 'movel' else 80
    sc.render.bake.view_from = 'ACTIVE_CAMERA'
    sc.render.bake.margin = 6
    bpy.ops.object.bake(type='COMBINED')
    return o, img


def fechar(o, img):
    img.filepath_raw = os.path.join(tempfile.mkdtemp(), img.name + '.png')
    img.file_format = 'PNG'
    img.save()
    o.data.materials.clear()
    m = bpy.data.materials.new(o.name)
    m.use_nodes = True
    t = m.node_tree.nodes.new('ShaderNodeTexImage')
    t.image = img
    m.node_tree.links.new(t.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.material_index = 0


# aplica as posições: as texturas procedurais usam coordenadas do objeto
bpy.ops.object.select_all(action='DESELECT')
todas = [o for l in P.PECAS.values() for o in l]
for o in todas:
    o.select_set(True)
bpy.context.view_layer.objects.active = todas[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

sc.render.resolution_x, sc.render.resolution_y = 900, 900
sc.render.filepath = PREVIA
if not GLB:
    bpy.ops.render.render(write_still=True)
    print('OK previa')
else:
    prontos = [gravar(g, l, 1024) for g, l in P.PECAS.items()]
    for o, img in prontos:
        fechar(o, img)
    bpy.ops.object.select_all(action='DESELECT')
    for o, _ in prontos:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=GLB, use_selection=True, export_image_format='WEBP', export_image_quality=84, export_normals=False, export_apply=True)
    print('OK glb', os.path.getsize(GLB), sum(len(p.vertices) - 2 for o, _ in prontos for p in o.data.polygons), 'tris')
