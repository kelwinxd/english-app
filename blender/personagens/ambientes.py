"""Fundo de cada ocasião: um ambiente renderizado e guardado como imagem.

  blender -b --python ambientes.py -- <entrevista|vendas|marketing|bar> <saida.png>

Fica atrás do personagem, desfocado; por isso as formas são simples.
"""
import bpy, math, os, random, sys
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pecas as P
from pecas import area, caixa, cor, folha, material, planta, ruido, texto, tijolo, torno, tubo

qual, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
sc, cam = P.cena(cor(226, 224, 220), .55, 72)
cam.location = (.14, -4.6, 1.52)
cam.rotation_euler = (Vector((0, 3, 1.5)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
cam.data.dof.use_dof = True
cam.data.dof.focus_distance = 4.6
cam.data.dof.aperture_fstop = .55
sc.render.resolution_x, sc.render.resolution_y = 840, 1120
random.seed(7)
PAR = 3.2  # parede do fundo
carvalho = ruido('carvalho', cor(150, 108, 68), cor(196, 152, 104), 5, .5, .1, (1, 6, 14))
nogueira = ruido('nogueira', cor(62, 38, 24), cor(104, 66, 42), 5, .45, .1, (1, 6, 14))
preto = material('preto', cor(28, 28, 30), .5)
branco = material('branco', cor(240, 238, 233), .7)
verde = ruido('verde', cor(38, 84, 44), cor(84, 134, 66), 12, .5)
barro = material('barro', cor(186, 104, 74), .85)
ouro = material('ouro', cor(212, 168, 92), .3, 1)


def sala(parede, piso):
    caixa('parede', (9, .1, 5), parede, (0, PAR + .05, 2), 0)
    caixa('piso', (9, 9, .1), piso, (0, 0, -.05), 0)


def quadro(x, z, w, h, moldura, dentro, passe=.05):
    caixa('moldura', (w, .035, h), moldura, (x, PAR - .02, z), .004)
    caixa('passe', (w - .04, .01, h - .04), branco, (x, PAR - .04, z), 0)
    caixa('arte', (w - .04 - 2 * passe, .01, h - .04 - 2 * passe), dentro, (x, PAR - .046, z), 0)


def livros(x0, x1, y, z, cores, hmin=.17, hmax=.26, fundo=.17):
    x = x0
    while x < x1 - .03:
        w, h = random.uniform(.018, .045), random.uniform(hmin, hmax)
        if random.random() > .08:
            caixa('livro', (w, fundo, h), random.choice(cores), (x + w / 2, y, z + h / 2), .002, 1)
        x += w + .002


def pendente(x, y, z, r, cupula, c, watts):
    tubo('fio', [(x, y, z), (x, y, 4)], .004, preto)
    torno('cupula', [(.02, r * .9), (r * .5, r * .75), (r, 0), (r * .97, 0), (r * .47, r * .7), (.02, r * .85)], cupula, (x, y, z))
    torno('lampada', [(0, -.045), (.03, -.03), (.042, 0), (.03, .03), (0, .045)], material('lampada', c, luz=14), (x, y, z + .02))
    l = bpy.data.lights.new('p', 'POINT')
    l.energy, l.color, l.shadow_soft_size = watts, c, .05
    o = bpy.data.objects.new('p', l)
    o.location = (x, y, z - .08)
    sc.collection.objects.link(o)


if qual == 'entrevista':
    sala(ruido('parede', cor(196, 200, 202), cor(204, 208, 210), 3, .95, 0), carvalho)
    # janela com persiana, à esquerda
    caixa('ceu', (1.5, .02, 1.9), material('ceu', cor(214, 232, 250), luz=1.25), (-1.15, PAR - .01, 1.75), 0)
    for k in range(7):  # prédios ao longe
        caixa('predio', (.17, .01, .35 + .13 * ((k * 3) % 5)), material('predio', cor(150 + 8 * k, 172 + 6 * k, 196), luz=.9),
              (-1.75 + .2 * k, PAR - .025, .95 + .065 * ((k * 3) % 5)), 0)
    for x in (-1.92, -1.15, -.38):
        caixa('caixilho', (.05, .07, 1.98), branco, (x, PAR - .04, 1.75))
    for z in (.78, 2.72):
        caixa('caixilho', (1.6, .07, .05), branco, (-1.15, PAR - .04, z))
    for k in range(13):
        caixa('persiana', (1.5, .035, .004), branco, (-1.15, PAR - .1, 2.68 - .045 * k), 0, rot=(.35, 0, 0))
    # estante com pastas
    ex, ew = 1.02, 1.15
    caixa('fundo', (ew, .02, 2.3), nogueira, (ex, PAR - .02, 1.15), 0)
    for x in (ex - ew / 2, ex + ew / 2):
        caixa('lateral', (.03, .32, 2.3), nogueira, (x, PAR - .17, 1.15))
    pastas = [material('p', cor(*c), .7) for c in ((44, 62, 92), (92, 106, 122), (206, 200, 188), (134, 60, 50), (60, 82, 74))]
    for i, z in enumerate((.32, .76, 1.20, 1.64, 2.08, 2.3)):
        caixa('prateleira', (ew, .32, .028), nogueira, (ex, PAR - .17, z))
        if i < 5:
            livros(ex - ew / 2 + .04, ex + (.12 if i % 2 else ew / 2 - .32), PAR - .16, z + .014, pastas, .22, .33)
    planta(ex + .33, PAR - .17, 1.655, .2, 14, verde, branco, .05, .02)
    torno('trofeu', [(0, 0), (.05, 0), (.05, .03), (.012, .05), (.012, .11), (.05, .16), (.06, .24), (0, .24)], ouro, (ex + .36, PAR - .17, 1.215))
    quadro(.12, 2.0, .42, .54, preto, material('diploma', cor(232, 224, 204), .8))
    texto('CERTIFICATE', .034, preto, (.12, PAR - .053, 2.1))
    planta(-.12, PAR - .35, 0, 1.25, 26, verde, branco, .16, .05, .42)
    area((-1.1, PAR - .5, 1.9), (0, 0, 1), (1.4, 1.6), 60, (.92, .96, 1))
    area((1, 0, 3.2), (.8, 3, 1), (2, 1), 45, (1, .93, .84))
elif qual == 'vendas':
    sala(material('parede', cor(226, 229, 233), .95), ruido('carpete', cor(84, 92, 104), cor(100, 108, 122), 60, .95))
    azul, azul2 = material('azul', cor(36, 92, 170), .6), material('azul2', cor(120, 170, 226), .6)
    caixa('faixa', (1.05, .012, 5), azul, (-1.5, PAR - .006, 2), 0)
    # quadro branco com o gráfico de vendas subindo
    caixa('quadro', (1.55, .03, 1.05), material('aluminio', cor(180, 184, 190), .35, .8), (-.42, PAR - .03, 1.86))
    caixa('branco', (1.49, .01, .99), material('lousa', cor(250, 250, 250), .25), (-.42, PAR - .046, 1.86), 0)
    texto('SALES 2027', .085, azul, (-.42, PAR - .055, 2.24))
    for k, h in enumerate((.16, .22, .20, .31, .38, .50)):
        caixa('barra', (.1, .01, h), azul if k == 5 else azul2, (-.98 + .2 * k, PAR - .055, 1.45 + h / 2), 0)
    laranja = material('laranja', cor(236, 122, 44), .6)
    tubo('linha', [(-1.0 + .2 * k, PAR - .065, 1.45 + h + .05) for k, h in enumerate((.16, .22, .20, .31, .38, .50))], .009, laranja)
    for k, c in enumerate(((255, 214, 90), (150, 214, 150), (255, 160, 150))):
        caixa('nota', (.085, .004, .085), material('nota', cor(*c), .9), (.2, PAR - .056, 2.16 - .12 * k), 0, rot=(0, .06 * (k - 1), 0))
    # aparador com troféus e plantas
    caixa('aparador', (1.7, .42, .75), branco, (1.05, PAR - .25, .375), .01)
    caixa('tampo', (1.74, .45, .035), carvalho, (1.05, PAR - .25, .765))
    for x, e in ((.62, 1), (.84, 1.3), (1.06, .9)):
        torno('trofeu', [(0, 0), (.055 * e, 0), (.055 * e, .04 * e), (.013, .06 * e), (.013, .13 * e), (.06 * e, .2 * e), (.075 * e, .3 * e), (0, .3 * e)], ouro, (x, PAR - .25, .782))
    planta(1.42, PAR - .25, .782, .42, 22, verde, branco, .08, .03)
    quadro(1.05, 1.92, .62, .8, preto, azul2)
    texto('CLOSE\nTHE\nDEAL', .115, preto, (1.05, PAR - .055, 1.94))
    planta(-1.75, PAR - .4, 0, 1.4, 26, verde, preto, .17, .05, .4)
    area((0, .6, 3.4), (0, 3.2, 1.4), (3, .8), 62, (1, .98, .95))
elif qual == 'marketing':
    cam.data.dof.aperture_fstop = 2.6  # a lousa precisa dar para ler
    parede = ruido('parede', cor(204, 180, 172), cor(212, 188, 180), 3, .95, 0)
    sala(parede, carvalho)
    vinho, vinho2, creme = material('vinho', cor(104, 20, 40), .6), material('vinho2', cor(150, 44, 58), .7), material('creme', cor(238, 220, 196), .9)
    preto2, rosado = material('capa', cor(38, 32, 36), .7), material('rosado', cor(246, 158, 178), .9)
    led = material('led', cor(255, 196, 120), luz=3.2)

    def prateleira(x, z, w, fundo=.30):
        caixa('prateleira', (w, fundo, .045), carvalho, (x, PAR - fundo / 2, z), .006)
        caixa('led', (w - .06, .015, .012), led, (x, PAR - .04, z - .03), 0)
        area((x, PAR - .09, z - .05), (x, PAR - .02, z - .8), (w * .9, .05), 2.6 * w, (1, .76, .50))

    # à esquerda: livros, jiboia, a imagem de Nossa Senhora e o monitor
    prateleira(-.72, 2.42, 1.15)
    livros(-1.25, -.47, PAR - .15, 2.443, [vinho, vinho2, preto2, vinho, material('cou', cor(120, 74, 48), .7)], .30, .42, .22)
    prateleira(-.72, 1.66, 1.15)
    torno('vaso', [(0, 0), (.075, 0), (.10, .13), (.105, .15), (.09, .15), (0, .13)], creme, (-.33, PAR - .16, 2.443))
    viva = ruido('viva', cor(58, 112, 44), cor(128, 172, 74), 10, .45)
    for r in range(9):  # ramos que caem
        x, y = -.33 + .036 * (r - 4), PAR - .30 - .02 * (r % 3)
        comp = (.75, .5, .95, .62, 1.05, .7, .9, .45, .6)[r]
        pts = [(x + .03 * math.sin(3 * t + r) + .05 * (r - 4) / 4 * t, y - .03 * t, 2.62 + .05 * math.sin(math.pi * min(1, t * 2)) - comp * t) for t in [k / 14 for k in range(15)]]
        tubo('ramo', pts, .005, viva)
        for k in range(1, 15):
            q, lado = pts[k], 1 if k % 2 else -1
            t = random.uniform(.075, .115)
            folha('jiboia', q, (q[0] + lado * t * .75, q[1] - .05, q[2] - t * .75), t * .42, viva)

    def santa(x, y, z, e):
        manto, tunica, pele, dour = material('manto', cor(62, 84, 98), .5), material('tunica', cor(232, 212, 184), .6), material('pele', cor(226, 180, 150), .6), ouro
        torno('base', [(0, 0), (.095 * e, 0), (.095 * e, .03 * e), (.075 * e, .045 * e), (0, .045 * e)], dour, (x, y, z))
        torno('manto', [(0, .04 * e), (.082 * e, .04 * e), (.088 * e, .15 * e), (.084 * e, .30 * e), (.076 * e, .40 * e), (.040 * e, .455 * e), (.046 * e, .50 * e), (.040 * e, .55 * e), (.018 * e, .578 * e), (0, .58 * e)], manto, (x, y, z))
        torno('tunica', [(0, .045 * e), (.056 * e, .045 * e), (.052 * e, .25 * e), (.045 * e, .38 * e), (.022 * e, .44 * e), (0, .44 * e)], tunica, (x, y - .045 * e, z))
        torno('rosto', [(0, -.036 * e), (.020 * e, -.026 * e), (.029 * e, 0), (.022 * e, .026 * e), (0, .036 * e)], pele, (x, y - .026 * e, z + .505 * e))
        for s in (-1, 1):  # braços e mãos postas
            tubo('braco', [(x + s * .062 * e, y - .05 * e, z + .35 * e), (x + s * .045 * e, y - .092 * e, z + .30 * e), (x + s * .008 * e, y - .108 * e, z + .355 * e)], .015 * e, manto)
            tubo('mao', [(x + s * .007 * e, y - .108 * e, z + .35 * e), (x + s * .004 * e, y - .102 * e, z + .41 * e)], .0085 * e, pele)
    santa(-.61, PAR - .17, 1.683, .90)
    # monitor com a marca
    caixa('aparador', (1.3, .5, .05), carvalho, (-.95, PAR - .45, .86), .008)
    caixa('monitor', (.78, .035, .50), preto, (-.92, PAR - .42, 1.27), .012)
    caixa('tela', (.74, .004, .46), material('tela', cor(70, 66, 92), luz=.45), (-.92, PAR - .44, 1.27), 0)
    caixa('arte', (.36, .004, .42), material('arte', cor(100, 16, 40), luz=.7), (-.80, PAR - .445, 1.26), 0)
    P.rosa(lambda u, v: Vector((-.80 + u, PAR - .452, 1.27 + v)), .27, material('traco', cor(236, 186, 150), luz=.9), .014)
    caixa('pe', (.06, .05, .2), preto, (-.92, PAR - .40, .97))

    # à direita: a lousa do plano de marketing
    bx, bz, bw, bh = .50, 2.17, .54, .78  # o celular mostra só 1,5 m da parede
    prateleira(.85, 2.74, 1.15)
    livros(1.0, 1.36, PAR - .15, 2.763, [vinho, preto2, creme], .24, .32)
    torno('vaso', [(0, 0), (.06, 0), (.09, .08), (.06, .16), (.035, .19), (.045, .22), (0, .22)], vinho, (.55, PAR - .15, 2.763))
    caixa('moldura', (bw, .035, bh), carvalho, (bx, PAR - .02, bz), .006)
    caixa('lousa', (bw - .05, .01, bh - .05), material('lousa', cor(246, 238, 234), .35), (bx, PAR - .04, bz), 0)
    tinta_v, tinta = material('tinta_v', cor(126, 22, 52), .8), material('tinta', cor(58, 48, 54), .8)
    y = PAR - .049
    texto('Marketing', .110, tinta_v, (bx - .01, y, bz + .275), fonte='segoescb.ttf', alto=.002)
    tubo('risco', [(bx - .20 + .040 * k, y, bz + .205 + .012 * math.sin(k * .5)) for k in range(11)], .005, tinta_v)
    for k, t in enumerate(('Planning', 'Content', 'Campaigns', 'Results', 'Calendar')):
        z, x = bz + .125 - .102 * k, bx - .205
        q = .025
        tubo('caixinha', [(x - q, y, z - q), (x + q, y, z - q), (x + q, y, z + q), (x - q, y, z + q), (x - q, y, z - q)], .0035, tinta)
        tubo('certo', [(x - .016, y - .003, z + .003), (x - .003, y - .003, z - .016), (x + .034, y - .003, z + .038)], .0065, tinta_v)
        texto(t, .074, tinta, (x + .052, y, z), fonte='segoescb.ttf', alto=.002, alinha='LEFT')
    for dx, dz in ((.225, .10), (.225, -.06)):
        caixa('nota', (.09, .004, .09), rosado, (bx + dx, PAR - .05, bz + dz), 0, rot=(0, .05, 0))
    caixa('aparador', (1.1, .4, .05), carvalho, (.95, PAR - .22, 1.02), .008)
    planta(1.02, PAR - .22, 1.045, .30, 20, viva, vinho, .08, .035)
    livros(.42, .78, PAR - .22, 1.045, [vinho, creme, vinho2], .17, .24)
    area((-.6, .3, 3.2), (0, 3.2, 1.7), (2.6, 1), 58, (1, .86, .76))
    area((1.4, .6, 2.4), (.8, 3.2, 1.8), (1, 1), 14, (1, .92, .88))
else:
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (*cor(60, 46, 40), 1)
    sala(tijolo('tijolo', cor(98, 50, 38), cor(124, 66, 48), cor(66, 52, 46)), nogueira)
    # estante iluminada com garrafas
    ambar = material('luz', cor(255, 176, 86), luz=1.7)
    caixa('painel', (3.0, .03, 1.62), ambar, (0, PAR - .05, 1.72), 0)
    vidros = [material('g', cor(*c), .08, coat=.6) for c in ((92, 44, 16), (30, 74, 40), (168, 98, 28), (206, 216, 214), (112, 24, 28), (28, 40, 66))]
    rotulos = [material('r', cor(*c), .8) for c in ((236, 226, 200), (30, 28, 28), (178, 40, 36), (214, 176, 92))]
    for z in (.92, 1.33, 1.74, 2.15, 2.56):
        caixa('prateleira', (3.1, .3, .035), nogueira, (0, PAR - .2, z))
    for x in (-1.55, -.52, .52, 1.55):
        caixa('montante', (.05, .3, 1.7), nogueira, (x, PAR - .2, 1.74))
    for z in (.94, 1.35, 1.76, 2.17):
        x = -1.48
        while x < 1.48:
            r, h = random.uniform(.032, .046), random.uniform(.23, .32)
            if min(abs(x - m) for m in (-.52, .52)) > .06:
                g = random.choice(vidros)
                torno('garrafa', [(0, 0), (r, 0), (r, h * .55), (r * .85, h * .66), (.013, h * .78), (.013, h * .97), (.016, h * .97), (.016, h), (0, h)], g, (x, PAR - .2, z), 16)
                torno('rotulo', [(r + .001, h * .16), (r + .001, h * .44)], random.choice(rotulos), (x, PAR - .2, z), 16)
            x += 2 * r + random.uniform(.012, .035)
    caixa('bancada', (3.4, .5, .9), nogueira, (0, PAR - .3, .45), .01)
    neon = material('neon', cor(255, 150, 60), luz=9)
    texto('The Tipsy Owl', .27, neon, (0, PAR - .1, 2.83), alto=.01)
    for x in (-.95, .95):
        pendente(x, 1.7, 2.42, .17, material('cupula', cor(24, 58, 48), .35, .4), cor(255, 196, 120), 20)
    area((0, 1, 3), (0, 3.2, 1.5), (2.4, .5), 26, (1, .78, .52))

sc.render.filepath = OUT
bpy.ops.render.render(write_still=True)
print('OK ambiente')
