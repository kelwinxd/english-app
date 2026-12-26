"""Gestos dos personagens das ocasiões. Cada um vira um clipe do .glb.

Posições em metros no espaço do personagem (frente = -Y; mão esquerda = +X).
`mesa` é a altura do tampo, que sai da própria pose de repouso.
"""
import math, os, sys
from mathutils import Vector

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'leo'))
import leo_gestos as G

DOWN = (0, 0, -1)


def alcance(s, pulso, mao, palma, curva, cotovelo=None):
    """Leva o pulso a um ponto (dois ossos) e devolve as rotações do braço."""
    lado = 1 if s == 'l' else -1
    ombro, cot, pul = (G.pos(f'{b}_{s}') for b in ('upperarm', 'lowerarm', 'hand'))
    a, b = (cot - ombro).length, (pul - cot).length
    d = Vector(pulso) - ombro
    r = min(d.length, (a + b) * 0.995)
    d.normalize()
    dica = Vector(cotovelo or (0.55 * lado, 0.25, -1))
    perp = (dica - d * dica.dot(d)).normalized()
    x = (a * a - b * b + r * r) / (2 * r)
    c = d * x + perp * math.sqrt(max(0, a * a - x * x))
    return G.arm_pose(s, c, d * r - c, mao, palma, curva)


def espelho(v):
    return (-v[0], v[1], v[2])


def dois(pulso_l, mao_l, palma_l, curva):
    return {**alcance('l', pulso_l, mao_l, palma_l, curva), **alcance('r', espelho(pulso_l), espelho(mao_l), espelho(palma_l), curva)}


def volta(n, dur, f):
    """Clipe em laço: n quadros-chave, o último igual ao primeiro."""
    return [(dur * k / n, f(2 * math.pi * k / n)) for k in range(n + 1)]


def repouso_padrao():
    return {**G.arm_pose('r', *G.REST['r']), **G.arm_pose('l', *G.REST['l'])}


def gestos(ident, mesa):
    """{nome: [(tempo, pose)]}. 'repouso' é o que o personagem faz enquanto escuta."""
    sh = G.pos('upperarm_l')
    peito = sh.z - 0.20  # altura das mãos ao gesticular
    clipes = {}

    if ident == 'emma':
        def base(a=0.0):  # queixo apoiado na mão esquerda, a direita descansa na mesa
            r = 0.0015 * math.sin(a)
            return {**alcance('l', (0.116, -0.170, 1.460 + r), (-1, 0.22, 0.10), (0, -0.25, -1), 52, (0.55, -0.55, -1)),
                    **alcance('r', (-0.10, -0.335, mesa + 0.045), (0.85, -0.55, -0.06), DOWN, 20 + 5 * math.sin(a))}
        clipes['repouso'] = volta(12, 4.0, base)
    elif ident == 'daniel':
        def base(a=0.0):  # a direita escreve na folha, a esquerda segura o papel
            return {**alcance('r', (-0.135 + 0.022 * math.sin(a), -0.40 + 0.006 * math.sin(2 * a), mesa + 0.055 + 0.002 * math.sin(6 * a)),
                              (0.42, -1, -0.30), (0.95, 0.25, -0.75), 34),
                    **G.arm_pose('l', *G.REST['l'])}
        clipes['repouso'] = volta(24, 4.0, base)
    elif ident == 'frank':
        def base(a=0.0):  # pano e copo na altura do peito, longe do rosto
            cx, cy, cz = COPO(peito)
            g = 0.05 * math.sin(a)
            return {**alcance('l', (cx + 0.082, cy + 0.095, cz - 0.012), (-0.30 + g, -1, 0.02), (-1, 0.28, 0.0), 50),
                    **alcance('r', (cx - 0.098 + 0.010 * math.cos(2 * a), cy + 0.092 + 0.014 * math.cos(2 * a), cz + 0.018 + 0.030 * math.sin(2 * a)),
                              (0.30, -1, 0.05), (1, 0.28, 0.0), 40)}
        clipes['repouso'] = volta(24, 3.0, base)

        def prepara(a):  # tudo abaixo do balcão: alcança a garrafa, serve e mexe
            alcanca = max(0, math.cos(a)) ** 2
            mexe = max(0, -math.cos(a))
            r = (-0.13 - 0.17 * alcanca + 0.028 * mexe * math.cos(6 * a), -0.35 + 0.028 * mexe * math.sin(6 * a), mesa - 0.22 + 0.05 * max(0, math.sin(a)) ** 2)
            l = (0.11 + 0.03 * math.sin(a), -0.36, mesa - 0.26 + 0.015 * math.sin(2 * a))
            return {**alcance('l', l, (-0.35, -1, -0.1), (-1, 0.2, -0.1), 48),
                    **alcance('r', r, (0.25, -1, -0.15), (0.9, 0.2, -0.4 - 0.8 * max(0, math.sin(a))), 46)}
        clipes['preparar'] = volta(36, 5.0, prepara)
    else:
        def base(a=0.0):
            return repouso_padrao()
        clipes['repouso'] = [(0, base()), (1, base())]

    r0 = base()
    if ident == 'frank':  # gesticula com o copo; o pano fica junto ao peito
        cx, cy, cz = COPO(peito)
        pano = alcance('r', (cx - 0.15, cy + 0.10, cz - 0.03), (0.25, -1, -0.05), (1, 0.28, 0), 40)

        def copo(x, y, z, inclina=0.0):
            return {**alcance('l', (cx + 0.082 + x, cy + 0.095 + y, cz - 0.012 + z), (-0.30 + inclina, -1, 0.02 + inclina), (-1, 0.28, inclina), 50), **pano}
        clipes['acenar'] = [(0, r0), (.4, copo(.12, -.06, .13)), (.6, copo(.12, -.06, .10, .1)), (.8, copo(.12, -.06, .13)), (1.1, copo(.11, -.05, .11)), (1.6, r0)]
        clipes['oferecer'] = [(0, r0), (.45, copo(.10, -.13, -.03, .15)), (1.2, copo(.11, -.13, -.02, .15)), (1.7, r0)]
        clipes['explicar'] = [(0, r0), (.4, copo(.08, -.05, .03)), (.65, copo(.10, -.07, -.03, .1)), (.95, copo(.12, -.07, .03)), (1.2, copo(.12, -.08, -.02, .1)), (1.8, r0)]
        clipes['receber'] = [(0, r0), (.45, copo(.17, -.05, .05, .2)), (1.1, copo(.18, -.05, .05, .2)), (1.6, r0)]
        return clipes
    r_only = lambda r, l=None: {**{k: v for k, v in r0.items()}, **r, **(l or {})}
    aceno = lambda x: r_only(G.arm_pose('r', *G.wave(x)))
    clipes['acenar'] = [(0, r0), (.35, aceno(-.1)), (.55, aceno(.16)), (.75, aceno(-.12)), (.95, aceno(.14)), (1.15, aceno(0)), (1.6, r0)]
    aberto = {**G.arm_pose('r', *G.OPEN['r']), **G.arm_pose('l', *G.OPEN['l'])}
    clipes['receber'] = [(0, r0), (.45, aberto), (1.1, aberto), (1.6, r0)]
    pede = r_only(G.arm_pose('r', *G.ASK['r']))
    clipes['oferecer'] = [(0, r0), (.4, pede), (1.2, pede), (1.7, r0)]

    # explica com as mãos: duas batidas, com as palmas uma de frente para a outra
    def explica(abre, sobe):
        return dois((0.15 + abre, -0.36, peito - 0.10 + sobe), (-0.05, -1, 0.35), (-1, 0.1, 0.25), 16)
    clipes['explicar'] = [(0, r0), (.4, explica(.0, .03)), (.62, explica(.03, -.02)), (.95, explica(.05, .04)), (1.15, explica(.07, -.01)), (1.45, explica(.07, .0)), (1.95, r0)]
    # um lado e depois o outro ("por um lado... por outro")
    direita = r_only(alcance('r', (-0.30, -0.36, peito - 0.08), (-0.25, -1, 0.15), (0.35, -0.2, 1), 14))
    esquerda = {**r0, **alcance('l', (0.30, -0.36, peito - 0.08), (0.25, -1, 0.15), (-0.35, -0.2, 1), 14)}
    ambas = {**direita, **alcance('l', (0.30, -0.36, peito - 0.08), (0.25, -1, 0.15), (-0.35, -0.2, 1), 14)}
    clipes['comparar'] = [(0, r0), (.4, direita), (.9, direita), (1.25, ambas), (1.7, ambas), (2.2, r0)]
    if ident == 'emma':  # empolgada: mãos abertas no alto, balançando
        def festa(z):
            return dois((0.24, -0.30, peito + 0.03 + z), (0.12, -0.45, 1), (-0.35, -1, 0.1), 8)
        clipes['animar'] = [(0, r0), (.35, festa(.03)), (.5, festa(-.01)), (.65, festa(.035)), (.8, festa(-.005)), (.95, festa(.03)), (1.15, festa(.0)), (1.65, r0)]
    return clipes


def COPO(peito):
    return (0.0, -0.40, peito + 0.02)
