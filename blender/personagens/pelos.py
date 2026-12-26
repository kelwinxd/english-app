"""Barba e coque, usados por criar.py.

A barba são tufos presos aos triângulos do rosto: cada um recebe o mesmo
deslocamento da pele nas formas da fala, então acompanha a boca.
"""
import bpy, bmesh, math
import numpy as np
from mathutils import Matrix, Vector

FALA = ('viseme_', 'mouthSmile', 'cheekSquint')
suave = lambda e0, e1, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - e0) / (e1 - e0), 0, 1))


def _forma(k, n):
    a = np.empty(n * 3)
    k.data.foreach_get('co', a)
    return a.reshape(-1, 3)


def _mapa(co, nor, m):
    """0 a 1: onde nasce barba. As alturas são relativas à boca (m)."""
    x, y, z = co[:, 0], co[:, 1] - m[1], co[:, 2] - m[2]
    g = np.degrees(np.arctan2(np.abs(x), -(y - 0.10)))  # 0 = frente, 80 = costeleta
    cima = np.interp(g, [0, 14, 20, 30, 45, 60, 70, 76, 90], [.027, .026, .022, .010, .004, .010, .030, .085, .085])
    baixo = np.interp(g, [0, 45, 75, 90], [-.070, -.056, -.026, .000])
    v = suave(0, .008, cima - z) * suave(0, .010, z - baixo) * (1 - suave(82, 89, g))
    boca = np.sqrt((x / .031) ** 2 + (z / .0125) ** 2)
    v *= suave(.92, 1.18, boca)
    v *= 1 - suave(.35, .7, -nor[:, 2]) * (z > .012)  # narinas
    return np.where(y > .125, 0, v)


def _textura(cor, rng, n=512, colunas=4):
    """Quatro tufos de fios que afinam na ponta, com alguns grisalhos."""
    a = np.zeros((n, n, 4), dtype=np.float32)
    cor = np.asarray(cor, dtype=np.float32) / 255
    a[..., :3] = cor
    L = n // colunas
    v = np.arange(n) / n  # 0 = raiz
    for c in range(colunas):
        for _ in range(30):
            x0, x1 = rng.uniform(.14, .86), rng.uniform(.10, .90)
            fim, onda, fase = rng.uniform(.62, .99), rng.uniform(0, .035), rng.uniform(0, 6)
            tom = cor * rng.uniform(.6, 1.35) if rng.random() > .14 else np.array([.52, .49, .46]) * rng.uniform(.8, 1.1)
            for j in range(int(fim * n)):
                t = v[j] / fim
                x = (c + x0 + (x1 - x0) * t * .6 + onda * math.sin(5 * t + fase)) * L
                r = 2.6 * (1 - t) ** .6 + .5
                i0, i1 = max(c * L, int(x - r - 1)), min((c + 1) * L, int(x + r + 2))
                d = np.clip(r + .5 - np.abs(np.arange(i0, i1) - x), 0, 1)
                a[j, i0:i1, :3] = a[j, i0:i1, :3] * (1 - d[:, None]) + tom * d[:, None]
                a[j, i0:i1, 3] = np.maximum(a[j, i0:i1, 3], d)
    return a


def _mascara(w, h, uvs, pesos):
    """Pinta triângulos na textura, interpolando o peso de cada vértice."""
    m = np.zeros((h, w), dtype=np.float32)
    for uv, p in zip(uvs, pesos):
        P = uv * (w, h)
        x0, y0 = np.maximum(np.floor(P.min(0)).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(P.max(0)).astype(int) + 2, (w, h))
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        (ax, ay), (bx, by), (cx, cy) = P
        det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(det) < 1e-9:
            continue
        u = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / det
        v = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / det
        q = 1 - u - v
        folga = 1.5 / max(1, math.sqrt(abs(det)))
        dentro = (u > -folga) & (v > -folga) & (q > -folga)
        s = m[y0:y1, x0:x1]
        s[dentro] = np.maximum(s[dentro], (u * p[0] + v * p[1] + q * p[2])[dentro])
    return np.clip(m, 0, 1)


def _sombra(img, uvs, pesos, cor, forca):
    """Escurece a pele sob a barba, para não aparecer couro claro entre os fios."""
    w, h = img.size
    a = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(h, w, 4)
    m = _mascara(w, h, uvs, pesos)[..., None] * forca
    a[..., :3] = a[..., :3] * (1 - m) + np.asarray(cor, dtype=np.float32) / 255 * m
    img.pixels.foreach_set(a.ravel())
    img.update()
    img.pack()


def barba(body, rig, pele, boca, cor, tufos=1200, comprimento=1.0):
    rng = np.random.default_rng(7)
    me, n = body.data, len(body.data.vertices)
    kb = me.shape_keys.key_blocks
    base = _forma(kb[0], n)
    co = base + sum((_forma(k, n) - base) * k.value for k in kb[1:] if k.value)
    formas = {k.name: _forma(k, n) - base for k in kb[1:] if k.name.startswith(FALA)}
    ids = {g.index for g in body.vertex_groups if g.name.startswith(('joint', 'helper'))}
    ajuda = np.array([any(g.group in ids for g in v.groups) for v in me.vertices])

    me.calc_loop_triangles()
    tri = np.array([t.vertices for t in me.loop_triangles])
    lo = np.array([t.loops for t in me.loop_triangles])
    nt = np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]])
    nor = np.zeros((n, 3))
    for k in range(3):
        np.add.at(nor, tri[:, k], nt)
    nor /= np.maximum(np.linalg.norm(nor, axis=1), 1e-12)[:, None]
    mapa = np.where(ajuda, 0, _mapa(co, nor, boca))
    ok = (mapa[tri].max(1) > .02) & ~ajuda[tri].any(1)
    # descarta o avesso dos lábios e a parte de dentro da boca
    from mathutils.bvhtree import BVHTree
    pele_t = [tuple(t) for t in tri[~ajuda[tri].any(1)]]
    bvh = BVHTree.FromPolygons([Vector(c) for c in co], pele_t)
    for i in np.where(ok)[0]:
        c, d = Vector(co[tri[i]].mean(0)), Vector(nt[i]).normalized()
        ok[i] = bvh.ray_cast(c + d * .0015, d, .06)[0] is None
    tri, lo, nt = tri[ok], lo[ok], nt[ok]

    uv = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    _sombra(pele, uv[lo], mapa[tri], np.asarray(cor) * .72, .82)

    peso = np.linalg.norm(nt, axis=1) * mapa[tri].mean(1)
    escolha = rng.choice(len(tri), tufos * 2, p=peso / peso.sum())
    vs, fs, uvs, dono, desl = [], [], [], [], {k: [] for k in formas}
    for i in escolha:
        if len(fs) >= tufos * 2:
            break
        b = rng.dirichlet((1, 1, 1))
        t = tri[i]
        dens = float(b @ mapa[t])
        if dens < .25:
            continue
        p, N = Vector(b @ co[t]), Vector(b @ nor[t]).normalized()
        z = p.z - boca[2]
        bigode = z > -.004 and abs(p.x) < .036
        lado = math.copysign(1, p.x)
        rumo = Vector((lado * (.9 if bigode else .12), -.25 if z < -.03 else 0, -1))  # sentido do pelo
        rumo = (rumo - N * rumo.dot(N)).normalized()
        rumo = Matrix.Rotation(rng.normal(0, .22), 3, N) @ rumo
        frente = max(0, 1 - abs(p.x) / .055)
        L = (.0095 if bigode else .010 + .010 * frente * (z < -.012)) * rng.uniform(.75, 1.2) * (.55 + .45 * dens) * comprimento
        larg = (.0062 if bigode else .0082) * rng.uniform(.8, 1.2)
        eixo = rumo.cross(N).normalized()
        c, k0 = int(rng.integers(4)), len(vs)
        for s, alto in ((0, -.0004), (.5, .0016), (1, .0030 if bigode else .0042)):
            m = p + rumo * L * s + N * (alto + rng.uniform(0, .0006))
            for l, u in ((-1, 0), (1, 1)):
                vs.append(tuple(m + eixo * larg / 2 * l * (1 - .25 * s) - N * .0009 * (1 if s else 0)))
                uvs.append(((c + .02 + .96 * u) / 4, .01 + .98 * s))
                dono.append(int(t[b.argmax()]))
                for f, d in formas.items():
                    desl[f].append(b @ d[t])
        for j in (0, 2):
            fs.append((k0 + j, k0 + j + 1, k0 + j + 3, k0 + j + 2))

    nova = bpy.data.meshes.new(body.name + '.barba')
    nova.from_pydata(vs, [], fs)
    nova.uv_layers.new(name='UVMap')
    for l in nova.loops:
        nova.uv_layers[0].data[l.index].uv = uvs[l.vertex_index]
    o = bpy.data.objects.new(body.name + '.barba', nova)
    bpy.context.scene.collection.objects.link(o)
    o.matrix_world = body.matrix_world
    for p in nova.polygons:
        p.use_smooth = True

    img = bpy.data.images.new('barba_diffuse', 512, 512, alpha=True)
    img.pixels.foreach_set(_textura(cor, rng).ravel())
    img.update()
    img.pack()
    mat = bpy.data.materials.new('Barba')
    mat.use_nodes = True
    b = mat.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = .7
    tx = mat.node_tree.nodes.new('ShaderNodeTexImage')
    tx.image = img
    mat.node_tree.links.new(tx.outputs[0], b.inputs['Base Color'])
    mat.node_tree.links.new(tx.outputs[1], b.inputs['Alpha'])
    nova.materials.append(mat)

    vs = np.array(vs)
    o.shape_key_add(name='Basis')
    for f, d in desl.items():
        k = o.shape_key_add(name=f)
        k.data.foreach_set('co', (vs + np.array(d)).ravel())
        k.value = 0
    ossos = {b.name for b in rig.data.bones}
    grupos = {g.index: g.name for g in body.vertex_groups if g.name in ossos}
    for i, d in enumerate(dono):
        for g in me.vertices[d].groups:
            if g.group in grupos and g.weight > .01:
                (o.vertex_groups.get(grupos[g.group]) or o.vertex_groups.new(name=grupos[g.group])).add([i], g.weight, 'REPLACE')
    o.modifiers.new('Armature', 'ARMATURE').object = rig
    o.parent = rig
    print('BARBA', len(fs) * 2, 'triângulos')
    return o


def coque(cabelo, centro, raio=.030):
    """Tira o rabo do 'ponytail01' e enrola as mechas num coque no alto da cabeça."""
    bm = bmesh.new()
    bm.from_mesh(cabelo.data)
    uvl, df = bm.loops.layers.uv.active, bm.verts.layers.deform.verify()
    resta, fora = set(bm.verts), []
    while resta:  # mechas soltas atrás = rabo
        pilha, ilha = [resta.pop()], []
        while pilha:
            v = pilha.pop()
            ilha.append(v)
            for e in v.link_edges:
                q = e.other_vert(v)
                if q in resta:
                    resta.discard(q)
                    pilha.append(q)
        if sum(v.co.y for v in ilha) / len(ilha) > .05:
            fora += ilha
    bmesh.ops.delete(bm, geom=fora, context='VERTS')
    gr = (cabelo.vertex_groups.get('head') or cabelo.vertex_groups.new(name='head')).index
    C = cabelo.matrix_world.inverted() @ Vector(centro)

    def tubo(pontos, normais, larg, alt, fim=False):
        N, M, aneis = 10, len(pontos), []
        for i, (p, nn) in enumerate(zip(pontos, normais)):
            t = (pontos[(i + 1) % M] - pontos[i - 1]).normalized()
            u = t.cross(nn).normalized()
            anel = []
            for k in range(N):
                a = 2 * math.pi * k / N
                v = bm.verts.new(p + u * math.cos(a) * larg + nn * math.sin(a) * alt)
                v[df][gr] = 1
                anel.append(v)
            aneis.append(anel)
        zig = lambda x: 1 - abs(2 * (x % 1) - 1)
        for i in range(M):
            for k in range(N):
                f = bm.faces.new((aneis[i][k], aneis[i][(k + 1) % N], aneis[(i + 1) % M][(k + 1) % N], aneis[(i + 1) % M][k]))
                f.smooth = True
                for l, (ii, kk) in zip(f.loops, ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))):
                    l[uvl].uv = (.036 + .046 * zig(kk / N), .33 + .12 * zig(2 * ii / M))

    # cada mecha dá a volta num plano inclinado diferente, como um nó de cabelo
    voltas = [(-6, 0, -.55, 1.0), (14, 40, -.12, 1.08), (-20, 100, .20, 1.03), (24, 200, .42, .92), (-14, 290, .72, .70), (30, 20, .93, .36)]
    for inclina, gira, h, r in voltas:
        R = Matrix.Rotation(math.radians(gira), 3, 'Z') @ Matrix.Rotation(math.radians(inclina), 3, 'X')
        P, N = [], []
        for k in range(28):
            a = 2 * math.pi * k / 28
            d = R @ Vector((math.cos(a), math.sin(a), 0))
            q = Vector((d.x * r, d.y * r, d.z * r * .8 + h * .74)) * raio
            q *= 1 + .05 * math.sin(3 * a + gira)
            P.append(C + q)
            N.append(Vector((q.x, q.y, q.z * 1.3)).normalized())
        tubo(P, N, raio * .42, raio * .25)
    nucleo = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=raio * .98, matrix=Matrix.Translation(C) @ Matrix.Diagonal((1, 1, .85, 1)))
    for v in nucleo['verts']:
        v[df][gr] = 1
        for l in v.link_loops:
            l[uvl].uv = (.05 + .02 * math.sin(v.co.x * 90), .39 + (v.co.z - C.z))
            l.face.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if all(v[df].get(gr) == 1 and (v.co - C).length < raio * 1.7 for v in f.verts)])
    bm.to_mesh(cabelo.data)
    bm.free()
