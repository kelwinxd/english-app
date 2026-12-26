"""Cabelo em mechas, maquiagem, camisa aberta e joias (Emma), usados por criar.py."""
import bpy, bmesh, math, os
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
import pelos
import uniforme as U

suave = pelos.suave


def pele_visivel(body):
    """Vértices na forma atual, normais e triângulos só do corpo (sem as malhas de apoio)."""
    me, n = body.data, len(body.data.vertices)
    kb = me.shape_keys.key_blocks
    base = pelos._forma(kb[0], n)
    co = base + sum((pelos._forma(k, n) - base) * k.value for k in kb[1:] if k.value)
    ids = {g.index for g in body.vertex_groups if g.name.startswith(('joint', 'helper'))}
    ajuda = np.array([any(g.group in ids for g in v.groups) for v in me.vertices])
    me.calc_loop_triangles()
    tri = np.array([t.vertices for t in me.loop_triangles])
    lo = np.array([t.loops for t in me.loop_triangles])
    ok = ~ajuda[tri].any(1)
    tri, lo = tri[ok], lo[ok]
    nt = np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]])
    nor = np.zeros((n, 3))
    for k in range(3):
        np.add.at(nor, tri[:, k], nt)
    nor /= np.maximum(np.linalg.norm(nor, axis=1), 1e-12)[:, None]
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get('uv', uv)
    return co, nor, tri, uv.reshape(-1, 2)[lo], nt


def ler(img):
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def salvar(img, a):
    img.pixels.foreach_set(np.clip(a, 0, 1).astype(np.float32).ravel())
    img.update()
    img.pack()


def maquiagem(body, img, boca, olho):
    """Batom rosado, blush, sombra e sardas."""
    co, nor, tri, uv, nt = pele_visivel(body)
    a = ler(img)
    h, w = a.shape[:2]
    x, y, z = np.abs(co[:, 0]), co[:, 1], co[:, 2]
    rosto = (y < boca[1] + .07) & (z > boca[2] - .06)

    def camada(m, cor, forca, onde=None):
        m = np.where(rosto, m, 0)
        k = m[tri].max(1) > .01
        mm = pelos._mascara(w, h, uv[k], m[tri[k]])
        if onde is not None:
            mm = mm * onde
        mm = mm[..., None] * forca
        lum = a[..., :3].mean(-1, keepdims=True)
        alvo = np.asarray(cor, dtype=np.float32) / 255
        a[..., :3] = a[..., :3] * (1 - mm) + alvo * (lum / .62) ** .8 * mm

    vermelho = suave(.17, .27, a[..., 0] - a[..., 1])
    d = np.sqrt((co[:, 0] / .031) ** 2 + ((z - boca[2]) / .0165) ** 2)
    camada(1 - suave(.8, 1.1, d), (204, 92, 92), .72, vermelho)
    camada(np.exp(-((x - .046) ** 2 + (z - olho[2] + .036) ** 2) / .017 ** 2), (226, 128, 112), .30)
    camada(np.exp(-((x - .034) ** 2 / .021 ** 2 + (z - olho[2] - .012) ** 2 / .0065 ** 2)), (140, 88, 74), .34)
    # sardas no nariz e nas maçãs do rosto
    rng = np.random.default_rng(4)
    p = np.exp(-((z - olho[2] + .027) / .015) ** 2) * (x < .066) * rosto * (nor[:, 1] < -.15)
    peso = np.linalg.norm(nt, axis=1) * p[tri].mean(1)
    for i in rng.choice(len(tri), 230, p=peso / peso.sum()):
        cx, cy = (rng.dirichlet((1, 1, 1)) @ uv[i]) * (w, h)
        r = rng.uniform(.6, 1.5) * w / 2048
        x0, x1, y0, y1 = int(cx - r - 2), int(cx + r + 3), int(cy - r - 2), int(cy + r + 3)
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        m = np.clip(r + .6 - np.hypot(X - cx, Y - cy), 0, 1)[..., None] * rng.uniform(.22, .55)
        a[y0:y1, x0:x1, :3] = a[y0:y1, x0:x1, :3] * (1 - m) + np.array([.60, .33, .20]) * m
    salvar(img, a)


def olhos(obj, arquivo, cinza=.62, claro=.8):
    img = next(n.image for m in obj.data.materials for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image)
    novo = bpy.data.images.load(arquivo)
    a = ler(novo)
    lum = a[..., :3].mean(-1, keepdims=True)
    a[..., :3] = (a[..., :3] * (1 - cinza) + lum * cinza) * claro
    salvar(novo, a)
    for m in obj.data.materials:
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image == img:
                n.image = novo


# ---------- cabelo ----------
def _mechas_textura(rng, raiz, meio, luz, n=1024):
    """Quatro mechas com pontas soltas (a última escura, para baixo) e uma faixa opaca para o couro."""
    a = np.zeros((n, n, 4), dtype=np.float32)
    raiz, meio, luz = (np.asarray(c, dtype=np.float32) / 255 for c in (raiz, meio, luz))
    L = n // 5
    v = np.arange(n) / n
    grad = suave(0, .22, v)[:, None]
    for c in range(5):
        fosco, x = c == 4, np.arange(L)
        a[:, c * L:(c + 1) * L, :3] = (raiz * (1 - grad) + meio * grad)[:, None] * (.62 if c == 3 else .82)
        if fosco:
            a[:, c * L:, 3] = 1
        for k in range(210):
            x0 = rng.uniform(0, 1) if fosco else np.clip(rng.normal(.5, .21), .03, .97)
            borda = abs(x0 - .5) * 2
            fim = 1 if fosco else rng.uniform(.70, 1) * (1 - .28 * borda ** 2)
            onda, fase, fr = rng.uniform(.004, .022), rng.uniform(0, 6), rng.uniform(3, 8)
            t = rng.random()
            tom = (meio * (.62 + .55 * t) if t < .72 else meio * (1 - (t - .72) * 2.6) + luz * (t - .72) * 2.6) * (.62 if c == 3 else 1)
            j = np.arange(int(fim * n))
            q = v[j] / fim
            cx = (x0 + (.5 - x0) * .35 * q ** 3 + onda * np.sin(fr * q + fase)) * L
            r = rng.uniform(.8, 2.0) * np.where(q > .8, (1 - q) / .2, 1) + .25
            d = np.clip(r[:, None] + .5 - np.abs(x[None] - cx[:, None]), 0, 1)
            col = raiz * (1 - grad[j]) + tom * grad[j]
            fatia = a[j, c * L:(c + 1) * L]
            fatia[..., :3] = fatia[..., :3] * (1 - d[..., None]) + col[:, None] * d[..., None]
            fatia[..., 3] = np.maximum(fatia[..., 3], d)
            a[j, c * L:(c + 1) * L] = fatia
    a[:, :4 * L, 3] *= suave(.002, .03, v)[:, None]  # a raiz some no couro cabeludo
    return a


def cabelo(body, rig, olho, cores, pele, mechas=190, comprimento=1.12):
    """Mechas onduladas que saem da risca, caem pelos ombros e emolduram o rosto."""
    rng = np.random.default_rng(11)
    co, nor, tri, uvp, nt = pele_visivel(body)
    ez = olho[2]
    eixo = Vector((0, -.040, 0))
    risca = .014

    def linha(p):  # altura da raiz do cabelo em volta da cabeça (0 = testa)
        g = math.degrees(math.atan2(abs(p[0]), -(p[1] - eixo.y)))
        return ez + np.interp(g, [0, 25, 45, 58, 72, 90, 110, 140, 180], [.059, .058, .047, .026, .006, .010, -.028, -.055, -.060])

    alto = np.array([c[2] - linha(c) if c[2] > ez - .09 and abs(c[0]) < .1 else -1 for c in co])
    # tinge a pele na raiz: a linha do cabelo fica suave, sem falhas
    raiz = suave(-.007, .005, alto)
    k = raiz[tri].max(1) > .01
    a = ler(pele)
    m = pelos._mascara(a.shape[1], a.shape[0], uvp[k], raiz[tri[k]])[..., None] * .93
    a[..., :3] = a[..., :3] * (1 - m) + np.asarray(cores[0], dtype=np.float32) / 255 * m
    salvar(pele, a)

    topo = tri[(alto[tri] > -.004).all(1)]
    casco = BVHTree.FromPolygons([Vector(c) for c in co], [tuple(t) for t in tri[np.abs(co[tri][..., 0]).max(1) < .16]])

    vs, uvs, fs, cabeca = [], [], [], []

    # couro cabeludo: faixa opaca com os fios saindo da risca
    mapa = {}
    for t in topo:
        f = []
        for i in t:
            if i not in mapa:
                mapa[i] = len(vs)
                borda = float(suave(-.004, .012, alto[i]))
                vs.append(Vector(co[i]) + Vector(nor[i]) * (.0006 + .0045 * borda))
                uvs.append((.81 + .18 * (1 - abs(2 * ((co[i][1] * 5) % 1) - 1)), .02 + 2.4 * abs(co[i][0] - risca)))
                cabeca.append(1.)
            f.append(mapa[i])
        fs.append(tuple(f))

    area = np.linalg.norm(np.cross(co[topo[:, 1]] - co[topo[:, 0]], co[topo[:, 2]] - co[topo[:, 0]]), axis=1)
    cand = []
    for i in rng.choice(len(topo), 6000, p=area / area.sum()):
        b = rng.dirichlet((1, 1, 1))
        cand.append((b @ co[topo[i]], b @ nor[topo[i]]))
    P = np.array([c[0] for c in cand])
    # mais raízes na risca e na moldura do rosto
    pesos = 1 + 2.2 * np.exp(-((P[:, 0] - risca) / .018) ** 2) + 1.4 * np.exp(-(np.array([p[2] - linha(p) for p in P]) / .014) ** 2) * (P[:, 1] < -.05)
    raizes, livre = [], np.ones(len(P), bool)
    for _ in range(mechas):
        q = np.where(livre, pesos * rng.uniform(.3, 1, len(P)), 0)
        i = int(q.argmax())
        raizes.append(i)
        livre &= np.linalg.norm(P - P[i], axis=1) > .0105 / math.sqrt(pesos[i] / 1.4)
        if not livre.any():
            livre[:] = True

    for ordem, i in enumerate(raizes):
        p, N = Vector(P[i]), Vector(cand[i][1]).normalized()
        s = 1 if p.x > risca else -1
        frente = p.y < -.050
        camada = rng.random()
        folga = .007 + .016 * camada
        # as da frente caem sobre o peito; as de trás, pelas costas e pelos ombros
        cai_y = (-.075 if frente else -.005 + .05 * rng.random()) if p.y < 0 else .05
        fim = (ez - .355 if frente or rng.random() < .5 else ez - .30) + rng.normal(0, .028)
        fim = ez + (fim - ez) * comprimento
        d = (N * .22 + Vector((s * .85, .30 if frente else .15, .02))).normalized()
        passo, pts = .014, [p - N * .002]
        for k in range(60):
            q = pts[-1]
            baixo = min(1, k / 9)
            alvo_x = s * (.078 + .016 * camada + .012 * float(suave(ez - .10, ez - .24, q.z)))
            puxa = Vector(((alvo_x - q.x) * 6 * baixo, (cai_y - q.y) * (5 if q.z < ez - .02 else 1.2) * baixo, -1.0 * (.35 + baixo)))
            d = (d * 1.5 + puxa * .55).normalized()
            q = q + d * passo
            for _ in range(2):
                loc, n, _, dist = casco.find_nearest(q)
                if n is not None and loc.z > ez - .30:
                    fora = (q - loc).dot(n)
                    m = min(folga, .003 + .0016 * k) + (.012 if q.z < ez - .13 else 0)
                    if fora < m and dist < .06:
                        q = q + n * (m - fora)
            if q.y < -.055 and ez - .105 < q.z < ez + .085:  # não cobre o rosto nem os óculos
                q.x = s * max(abs(q.x), (.071 + .010 * camada) * float(suave(ez + .085, ez + .025, q.z)))
            q.x = max(-.128, min(.128, q.x))
            pts.append(q)
            if q.z < fim:
                break
        for _ in range(8):
            pts = [pts[0]] + [(a + b * 2 + c) / 4 for a, b, c in zip(pts, pts[1:], pts[2:])] + [pts[-1]]
        comp = [0.]
        for a, b in zip(pts, pts[1:]):
            comp.append(comp[-1] + (b - a).length)
        total = comp[-1]
        M = 22 if total > .2 else 10
        fase, onda = rng.uniform(0, .9) + (2.2 if s > 0 else 0) + p.y * 16, rng.uniform(.150, .185)
        amp = rng.uniform(.010, .018)
        larg = rng.uniform(.022, .034)
        col = 3 if camada < .22 else int(rng.integers(3))
        k0, lado0 = len(vs), None
        for j in range(M):
            t = (j / (M - 1)) ** .92
            dd = t * total
            a = min(np.searchsorted(comp, dd), len(pts) - 1)
            a = max(1, a)
            f = (dd - comp[a - 1]) / max(1e-6, comp[a] - comp[a - 1])
            c = pts[a - 1].lerp(pts[a], min(1, f))
            tg = (pts[a] - pts[a - 1]).normalized()
            loc, n, _, dist = casco.find_nearest(c)
            radial = Vector((c.x, (c.y - eixo.y) * .8, .15 if c.z > ez else 0)).normalized()
            n = (radial + (n * 1.2 if n is not None and dist < .05 else Vector())).normalized()
            lado = tg.cross(n).normalized()
            if lado0 and lado.dot(lado0) < 0:
                lado = -lado
            lado0 = lado
            n = lado.cross(tg).normalized()
            if n.dot(radial) < 0:
                n = -n
            solto = float(suave(.12, .42, dd / max(total, .3)))
            w = 2 * math.pi * dd / onda + fase
            c = c + lado * math.sin(w) * amp * solto + n * (math.cos(w) * amp * .55 * solto + .002 * camada)
            giro = .5 * math.sin(w + .8) * solto
            lt = (lado * math.cos(giro) + n * math.sin(giro)) * larg / 2 * (.62 + .38 * min(1, t * 5)) * (1 - .45 * t ** 3)
            for u, e in ((0, -1), (.5, 0), (1, 1)):
                vs.append(c + lt * e + (n * larg * .16 if e == 0 else Vector()))
                uvs.append(((col + .02 + .96 * u) / 5, .005 + .99 * t))
                cabeca.append(float(suave(ez - .215, ez - .125, c.z)))
        for j in range(M - 1):
            for u in (0, 1):
                a = k0 + j * 3 + u
                fs.append((a, a + 1, a + 4, a + 3))

    me = bpy.data.meshes.new(body.name + '.mechas')
    me.from_pydata([tuple(v) for v in vs], [], fs)
    me.uv_layers.new(name='UVMap')
    for l in me.loops:
        me.uv_layers[0].data[l.index].uv = uvs[l.vertex_index]
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(body.name + '.mechas', me)
    bpy.context.scene.collection.objects.link(o)
    img = bpy.data.images.new('mechas_diffuse', 1024, 1024, alpha=True)
    salvar(img, _mechas_textura(rng, *cores))
    m = bpy.data.materials.new('Mechas')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = .5
    tx = m.node_tree.nodes.new('ShaderNodeTexImage')
    tx.image = img
    m.node_tree.links.new(tx.outputs[0], b.inputs['Base Color'])
    m.node_tree.links.new(tx.outputs[1], b.inputs['Alpha'])
    me.materials.append(m)
    gh, gt = o.vertex_groups.new(name='head'), o.vertex_groups.new(name='spine_03')
    for i, w in enumerate(cabeca):
        if w > .001:
            gh.add([i], w, 'REPLACE')
        if w < .999:
            gt.add([i], 1 - w, 'REPLACE')
    o.modifiers.new('Armature', 'ARMATURE').object = rig
    o.parent = rig
    print('MECHAS', len(raizes), 'tri', sum(len(p.vertices) - 2 for p in me.polygons))
    return o


# ---------- roupa ----------
def _pesos(o, nomes):
    ids = {g.index for g in o.vertex_groups if g.name.startswith(nomes)}
    return np.array([sum(g.weight for g in v.groups if g.group in ids) for v in o.data.vertices])


def camisa_aberta(body, camisa, blusa, rig, pescoco):
    """Abre a camisa na frente, dobra as mangas e mostra a blusa por baixo."""
    B = rig.data.bones
    cot, pul = B['lowerarm_l'].head_local.copy(), B['hand_l'].head_local.copy()
    eixo = (pul - cot).normalized()
    corte = (pul - cot).length * .40

    # corpo: esconde só o que a blusa cobre e os braços dentro da manga
    gc, gb = body.vertex_groups['Delete.' + camisa.name.split('.')[-1]], body.vertex_groups['Delete.' + blusa.name.split('.')[-1]]
    braco = _pesos(body, ('upperarm', 'lowerarm', 'hand'))
    fora_c, fora_b = [], []
    for v in body.data.vertices:
        gs = {g.group for g in v.groups}
        p = Vector((abs(v.co.x), v.co.y, v.co.z))
        if gc.index in gs:
            manga = braco[v.index] > .5 and (p - cot).dot(eixo) < corte - .02
            if not (manga or gb.index in gs or (p.x > .085 and p.z < pescoco - .05 and braco[v.index] <= .5)):
                fora_c.append(v.index)
    gc.remove(fora_c)

    # blusa: sem as mangas, que ficariam vazando pela camisa
    bm = bmesh.new()
    bm.from_mesh(blusa.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if abs(v.co.x) > .138], context='VERTS')
    bm.to_mesh(blusa.data)
    bm.free()
    bpy.context.view_layer.update()
    alvo = [U.tree(blusa), U.tree(body)]

    bm = bmesh.new()
    bm.from_mesh(camisa.data)
    df, uvl = bm.verts.layers.deform.verify(), bm.loops.layers.uv.active
    largo = lambda z: .058 - (z - pescoco + .10) * (.17 if z > pescoco - .10 else .10)
    for s in (-1, 1):
        for z0, z1 in ((pescoco + .10, pescoco - .10), (pescoco - .10, pescoco - .60)):
            a, b = Vector((s * largo(z0), 0, z0)), Vector((s * largo(z1), 0, z1))
            n = Vector((0, 1, 0)).cross(b - a).normalized()
            fr = [f for f in bm.faces if f.calc_center_median().y < -.045 and 0 < f.calc_center_median().x * s < .16 and min(z0, z1) - .01 < f.calc_center_median().z < max(z0, z1) + .01]
            bmesh.ops.bisect_plane(bm, geom=list({e for f in fr for e in f.edges} | {v for f in fr for v in f.verts}) + fr, plane_co=a, plane_no=n, dist=1e-5)
        n = Vector((eixo.x * s, eixo.y, eixo.z))
        fr = [f for f in bm.faces if f.calc_center_median().x * s > .2]
        bmesh.ops.bisect_plane(bm, geom=list({e for f in fr for e in f.edges} | {v for f in fr for v in f.verts}) + fr,
                               plane_co=Vector((cot.x * s, cot.y, cot.z)) + n * corte, plane_no=n, dist=1e-5)
    apaga = []
    for f in bm.faces:
        c = f.calc_center_median()
        q = Vector((abs(c.x), c.y, c.z)) - cot
        if (c.y < -.045 and abs(c.x) < largo(c.z)) or (abs(c.x) > .2 and q.dot(eixo) > corte):
            apaga.append(f)
    bmesh.ops.delete(bm, geom=apaga, context='FACES')
    # afasta da blusa o que estiver colado nela
    for v in bm.verts:
        for t in alvo:
            loc, n, _, dist = t.find_nearest(v.co)
            if loc is not None and dist < .035:
                f = (v.co - loc).dot(n)
                minimo = .007 + .004 * float(suave(pescoco - .03, pescoco - .08, v.co.z))  # a gola tem duas camadas
                if f < minimo:
                    v.co += n * (minimo - f)
    bm.normal_update()
    # borda da abertura: vira para dentro e dá espessura; punho dobrado na manga
    borda = [e for e in bm.edges if e.is_boundary]
    abertura = [e for e in borda if all(v.co.y < -.03 and abs(v.co.x) < .10 for v in e.verts)]
    r = bmesh.ops.extrude_edge_only(bm, edges=abertura)
    for v in (x for x in r['geom'] if isinstance(x, bmesh.types.BMVert)):
        v.co += Vector((math.copysign(.004, v.co.x), .007, 0))
    for s in (-1, 1):
        n = Vector((eixo.x * s, eixo.y, eixo.z))
        c0 = Vector((cot.x * s, cot.y, cot.z))
        anel = [e for e in bm.edges if e.is_boundary and all(abs(v.co.x) > .2 and v.co.x * s > 0 and abs((v.co - c0).dot(n) - corte) < .004 for v in e.verts)]
        if not anel:
            continue
        vv = {v for e in anel for v in e.verts}
        meio = sum((v.co for v in vv), Vector()) / len(vv)
        for anda, abre in ((.004, .0035), (-.004, .0075), (-.040, .0090), (-.045, .0040)):
            r = bmesh.ops.extrude_edge_only(bm, edges=anel)
            novos = [x for x in r['geom'] if isinstance(x, bmesh.types.BMVert)]
            anel = [x for x in r['geom'] if isinstance(x, bmesh.types.BMEdge)]
            for v in novos:
                k = (v.co - meio).dot(n)
                raio = v.co - meio - n * k
                base = getattr(camisa_aberta, 'r', {}).setdefault((s, round(math.atan2(raio.dot(n.orthogonal()), raio.dot(n.cross(n.orthogonal()))), 3)), raio.length)
                v.co = meio + n * anda + raio.normalized() * (base + abre)
    for f in bm.faces:
        f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(camisa.data)
    bm.free()


camisa_aberta.r = {}


def canelado(img):
    """Relevo de ribana na blusa branca."""
    a = ler(img)
    y = np.arange(a.shape[0])
    a[..., :3] *= (.965 + .035 * np.sin(2 * math.pi * y / (a.shape[0] / 420)))[:, None, None]
    salvar(img, a)


# ---------- joias ----------
def _tubo(nome, pontos, raio, mat, rig, fechado=False, lados=8):
    vv, ff, n = [], [], len(pontos)
    for i, p in enumerate(pontos):
        t = ((pontos[(i + 1) % n] if fechado or i < n - 1 else p) - (pontos[i - 1] if fechado or i else p)).normalized()
        u = t.cross(Vector((0, 1, 0)) if abs(t.y) < .9 else Vector((0, 0, 1))).normalized()
        w = t.cross(u)
        vv += [tuple(p + (u * math.cos(2 * math.pi * k / lados) + w * math.sin(2 * math.pi * k / lados)) * raio) for k in range(lados)]
    for i in range(n if fechado else n - 1):
        for k in range(lados):
            a, b = i * lados + k, i * lados + (k + 1) % lados
            ff.append((a, b, ((i + 1) % n) * lados + (k + 1) % lados, ((i + 1) % n) * lados + k))
    return U.mesh(nome, vv, ff, [mat], rig, sub=0)


def _disco(nome, c, n, r, esp, mat, rig, lados=28, borda=.0015):
    n = Vector(n).normalized()
    u = n.orthogonal().normalized()
    w = n.cross(u)
    perfil = [(0, 0), (r, 0), (r, esp * .7), (r - borda, esp), (r - borda * 1.8, esp * .75), (0, esp * .75)]
    vv = [tuple(c + n * z + (u * math.cos(2 * math.pi * k / lados) + w * math.sin(2 * math.pi * k / lados)) * max(q, 1e-4)) for q, z in perfil for k in range(lados)]
    ff = [(j * lados + k, j * lados + (k + 1) % lados, (j + 1) * lados + (k + 1) % lados, (j + 1) * lados + k) for j in range(len(perfil) - 1) for k in range(lados)]
    return U.mesh(nome, vv, ff, [mat], rig, sub=0)


def joias(body, blusa, rig, pescoco, olho):
    ouro = U.mat('ouro', (.80, .50, .16), .28)
    next(n for n in ouro.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Metallic'].default_value = .75
    co, nor, tri, _, _ = pele_visivel(body)
    corpo = BVHTree.FromPolygons([Vector(c) for c in co], [tuple(t) for t in tri])
    pano = U.tree(blusa)

    def frente(x, z):
        ys = [h[0].y for h in (t.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0))) for t in (corpo, pano)) if h[0]]
        return min(ys)

    # corrente: contorna o pescoço e desce em V até a medalha
    fundo, alto = pescoco - .165, pescoco + .012
    p = []
    for k in range(41):
        q = k / 40 * 2 - 1
        x = .058 * math.copysign(abs(q) ** .9, q)
        z = fundo + (alto - fundo) * abs(q) ** 1.25
        p.append(Vector((x, frente(x, z) - .0030, z)))
    for _ in range(2):
        p = [p[0]] + [Vector((b.x, min(b.y, (a.y + c.y) / 2), b.z)) for a, b, c in zip(p, p[1:], p[2:])] + [p[-1]]
    U.weights_bone(_tubo('corrente', p, .0013, ouro, rig, lados=6), 'spine_03')
    c = Vector((0, frente(0, fundo - .012) - .0025, fundo - .013))
    U.weights_bone(_disco('medalha', c, (0, -1, .12), .0125, .0022, ouro, rig), 'spine_03')

    # argolas
    for s in (-1, 1):
        orelha = [v for v in co if v[0] * s > .055 and olho[2] - .052 < v[2] < olho[2] - .02 and -.07 < v[1] < 0]
        lobo = Vector(max(orelha, key=lambda v: v[0] * s - .55 * (v[2] - olho[2])))
        r = .0115
        a = [Vector((lobo.x + s * .0015 + s * .003 * math.sin(2 * math.pi * k / 28), lobo.y + r * math.cos(2 * math.pi * k / 28), lobo.z - r * .55 + r * math.sin(2 * math.pi * k / 28))) for k in range(28)]
        U.weights_bone(_tubo(f'argola{s}', a, .0022, ouro, rig, True), 'head')

    # relógio no pulso esquerdo
    B = rig.data.bones
    cot, pul = B['lowerarm_l'].head_local.copy(), B['hand_l'].head_local.copy()
    e = (pul - cot).normalized()
    c = cot.lerp(pul, .90)
    ind, mind = B['index_01_l'].head_local - pul, B['pinky_01_l'].head_local - pul
    palma = ind.cross(mind).normalized()
    if palma.dot(Vector((-1, 0, -1))) < 0:
        palma = -palma
    dorso = -(palma - e * palma.dot(e)).normalized()
    w = e.cross(dorso)
    K, vv, ff = 48, [], []
    raios = []
    for k in range(K):
        a = 2 * math.pi * k / K
        d = dorso * math.cos(a) + w * math.sin(a)
        h = corpo.ray_cast(c + d * .08, -d, .09)[0]
        raios.append(((h - c).length if h else .026) + .0016)
    for k in range(K):
        a = 2 * math.pi * k / K
        d = dorso * math.cos(a) + w * math.sin(a)
        r = max(raios[k], (raios[k - 1] + raios[(k + 1) % K]) / 2)
        g = .0026 if k % 2 else .0014  # elos
        for z, x in ((-.0065, 0), (-.0065, g), (.0065, g), (.0065, 0)):
            vv.append(tuple(c + e * z + d * (r + x)))
    for k in range(K):
        for j in range(4):
            q = (k + 1) % K
            ff.append((k * 4 + j, k * 4 + (j + 1) % 4, q * 4 + (j + 1) % 4, q * 4 + j))
    U.weights_bone(U.mesh('pulseira', vv, ff, [ouro], rig, sub=0), 'lowerarm_l')
    U.weights_bone(_disco('relogio', c + dorso * (raios[0] - .001), dorso, .0165, .0065, ouro, rig, borda=.002), 'lowerarm_l')
    U.weights_bone(_disco('mostrador', c + dorso * (raios[0] + .0036), dorso, .0135, .0010, U.mat('mostrador', (.86, .66, .36), .35), rig, borda=.0003), 'lowerarm_l')
