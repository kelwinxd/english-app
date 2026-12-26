"""Uniforme de lanchonete: camiseta vermelha, calca preta, avental, cracha e bone."""
import bpy, bmesh, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

RED, DARK, CREAM = (.42, .02, .022), (.022, .024, .03), (.85, .80, .70)

def mat(n, col, rough=.75):
    m = bpy.data.materials.new(n); m.use_nodes = True
    b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough
    return m

def tree(o):
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh()
    t = BVHTree.FromPolygons([o.matrix_world @ v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    e.to_mesh_clear(); return t

def mesh(name, vs, fs, mats, rig, thick=0., idx=None, bevel=0, sub=1, off=1):
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for m in mats: me.materials.append(m)
    if idx:
        for p, i in zip(me.polygons, idx): p.material_index = i
    for p in me.polygons: p.use_smooth = True
    if thick: s = o.modifiers.new('Espessura', 'SOLIDIFY'); s.thickness = thick; s.offset = off
    if sub: o.modifiers.new('Suave', 'SUBSURF').levels = sub; o.modifiers['Suave'].render_levels = sub
    a = o.modifiers.new('Armature', 'ARMATURE'); a.object = rig
    o.parent = rig; return o

def weights_bone(o, bone): o.vertex_groups.new(name=bone).add(range(len(o.data.vertices)), 1, 'REPLACE')

def weights_near(o, src, rig, rigid_below=None):
    kd = KDTree(len(src.data.vertices))
    for v in src.data.vertices: kd.insert(src.matrix_world @ v.co, v.index)
    kd.balance(); bones = set(rig.data.bones.keys())
    for v in o.data.vertices:
        acc = {}
        near = kd.find_n(v.co, 6)
        for _, i, d in near:
            for g in src.data.vertices[i].groups:
                n = src.vertex_groups[g.group].name
                if n in bones and not n.startswith(('thigh', 'calf', 'upperarm', 'lowerarm')): acc[n] = acc.get(n, 0) + g.weight / (d + .005)
        if rigid_below and v.co.z < rigid_below or not acc: acc = {'pelvis': 1}
        t = sum(acc.values())
        for n, w in acc.items(): (o.vertex_groups.get(n) or o.vertex_groups.new(name=n)).add([v.index], w / t, 'REPLACE')

def pintar(clothes):
    """Camiseta branca -> vermelha e jeans -> preto, separando as pecas soltas da malha."""
    me = clothes.data; base = me.materials[0]
    adj = [[] for _ in me.vertices]
    for e in me.edges: a, b = e.vertices; adj[a].append(b); adj[b].append(a)
    comp = [-1] * len(adj); tops = []
    for s in range(len(adj)):
        if comp[s] >= 0: continue
        c = len(tops); st = [s]; comp[s] = c; zs = []
        while st:
            v = st.pop(); zs.append(me.vertices[v].co.z)
            for n in adj[v]:
                if comp[n] < 0: comp[n] = c; st.append(n)
        tops.append((min(zs), max(zs), len(zs)))
    print('PARTES', [(round(a, 2), round(b, 2), n) for a, b, n in tops])
    def tint(name, col, liso=False):
        m = base.copy(); m.name = name; nt = m.node_tree
        b = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); inp = b.inputs['Base Color']
        if liso:  # sem a textura original, que tem um logo estampado
            nt.links.remove(inp.links[0]); inp.default_value = (*col, 1); b.inputs['Roughness'].default_value = .85
            return m
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1
        src = inp.links[0].from_socket; nt.links.new(src, mx.inputs[6]); mx.inputs[7].default_value = (*col, 1); nt.links.new(mx.outputs[2], inp)
        return m
    me.materials.clear(); me.materials.append(tint('Camiseta', (.40, .018, .022), True)); me.materials.append(tint('Calca', (.10, .09, .085)))
    for p in me.polygons: p.material_index = 0 if tops[comp[p.vertices[0]]][1] > 1.25 else 1

def avental(clothes, rig, t, nome='LEO', cor=DARK, largura=1.0):
    m = mat('Avental', cor, .85)
    def front(x, z, d=.011):
        h = t.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))[0]
        return h.y - d if h else None
    Z0, Z1, WAIST, NX, NZ = .66, 1.36, 1.08, 17, 34
    ys = []
    for j in range(NZ):
        z = Z0 + (Z1 - Z0) * j / (NZ - 1)
        hw = .185 if z < WAIST else .185 - (.185 - .105) * min(1, (z - WAIST) / .13) ** .7
        hw *= largura
        row = [(hw * (2 * i / (NX - 1) - 1)) for i in range(NX)]
        ys.append([[x, front(x, z), z] for x in row])
    for r in ys:  # tecido estica por cima dos vaos
        val = [p[1] for p in r if p[1] is not None]
        for p in r: p[1] = p[1] if p[1] is not None else max(val)
    waist = min(range(NZ), key=lambda j: abs(ys[j][0][2] - WAIST + .06))
    for j in range(waist - 1, -1, -1):  # saia cai reta a partir do quadril
        for i in range(NX): ys[j][i][1] = min(ys[j][i][1], ys[j + 1][i][1] + .002)
    for _ in range(4):
        c = [[p[1] for p in r] for r in ys]
        for j in range(NZ):
            for i in range(NX):
                n = [c[a][b] for a, b in ((j-1, i), (j+1, i), (j, i-1), (j, i+1)) if 0 <= a < NZ and 0 <= b < NX]
                ys[j][i][1] = min(c[j][i], sum(n) / len(n))
    vs = [tuple(p) for r in ys for p in r]
    fs = [(j*NX+i, j*NX+i+1, (j+1)*NX+i+1, (j+1)*NX+i) for j in range(NZ-1) for i in range(NX-1)]
    o = mesh('Leo.avental', vs, fs, [m], rig, .004); weights_near(o, clothes, rig, 1.0)
    # tira da cintura: raios de fora para o eixo do corpo
    vs, N = [], 48
    cy = t.ray_cast(Vector((0, -1, WAIST)), Vector((0, 1, 0)))[0].y * .5 + t.ray_cast(Vector((0, 1, WAIST)), Vector((0, -1, 0)))[0].y * .5
    for k in range(N):
        a = 2 * math.pi * k / N; d = Vector((math.cos(a), math.sin(a), 0))
        for z in (WAIST - .016, WAIST + .016):
            h = t.ray_cast(Vector((0, cy, z)) + d * .27, -d)[0]; vs.append(tuple(h + d * .009))
    fs = [(2*k, 2*((k+1) % N), 2*((k+1) % N)+1, 2*k+1) for k in range(N)]
    s = mesh('Leo.avental_tira', vs, fs, [m], rig, .003); weights_near(s, clothes, rig)
    # alcas: do peito por cima dos ombros ate as costas
    for sg in (-1, 1):
        path = []
        for q in range(9):
            u = q / 8; x = sg * (.098 - .012 * u); z = 1.35 + .13 * u; y = front(x, z, .013)
            if y is not None: path.append(Vector((x, y, z)))
        yb = 0.10; y0 = path[-1].y
        for q in range(1, 10):
            yy = y0 + (yb - y0) * q / 9; h = t.ray_cast(Vector((sg * .086, yy, 1.75)), Vector((0, 0, -1)))[0]
            if h: path.append(h + Vector((0, 0, .012)))
        z1 = path[-1].z
        for q in range(1, 11):
            z = z1 + (WAIST - z1) * q / 10; h = t.ray_cast(Vector((sg * .086, 1, z)), Vector((0, -1, 0)))[0]
            if h: path.append(h + Vector((0, .012, 0)))
        vs = [tuple(p + Vector((dx, 0, 0))) for p in path for dx in (-.013, .013)]
        fs = [(2*i, 2*i+1, 2*i+3, 2*i+2) for i in range(len(path) - 1)]
        a = mesh(f'Leo.alca{sg}', vs, fs, [m], rig, .003); weights_near(a, clothes, rig)
    # cracha
    x, z = .055, 1.285; y = front(x, z, .024)
    w, h = .030, .0125
    c = mesh('Leo.cracha', [(x-w, y, z-h), (x+w, y, z-h), (x+w, y, z+h), (x-w, y, z+h)], [(0, 1, 2, 3)], [mat('Cracha', CREAM, .35)], rig, .003, sub=0)
    weights_near(c, clothes, rig)
    cu = bpy.data.curves.new('LEO', 'FONT'); cu.body = nome; cu.size = .021 * min(1, 3.4 / len(nome)); cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = .0006
    tx = bpy.data.objects.new('tmp', cu); bpy.context.scene.collection.objects.link(tx)
    tx.location = (x, y - .0045, z); tx.rotation_euler = (math.pi / 2, 0, 0)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(tx.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.transform(tx.matrix_world)
    o = mesh('Leo.nome', [tuple(v.co) for v in me.vertices], [tuple(p.vertices) for p in me.polygons], [mat('Letras', RED, .5)], rig, sub=0)
    weights_near(o, clothes, rig); bpy.data.objects.remove(tx)

def bone(body, hair, rig):
    tb, th = tree(body), tree(hair)
    ebz = max((bpy.data.objects[n].matrix_world @ v.co).z for n in [x.name for x in bpy.data.objects if 'eyebrow' in x.name] for v in bpy.data.objects[n].data.vertices)
    zf = ebz + .024  # aba logo acima da testa
    f = tb.ray_cast(Vector((0, -1, zf)), Vector((0, 1, 0)))[0]; b = th.ray_cast(Vector((0, 1, zf)), Vector((0, -1, 0)))[0]
    C = Vector((0, (f.y + b.y) / 2, zf - .012)); tilt = math.radians(9)
    ax_y = Vector((0, math.cos(tilt), -math.sin(tilt))); ax_z = Vector((0, math.sin(tilt), math.cos(tilt))); ax_x = Vector((1, 0, 0))
    N, M = 48, 11
    R = [[0] * N for _ in range(M)]
    dirs = [[None] * N for _ in range(M)]
    for j in range(M):
        e = math.radians(88 * j / (M - 1))
        for k in range(N):
            a = 2 * math.pi * k / N
            d = ((ax_x * math.sin(a) - ax_y * math.cos(a)) * math.cos(e) + ax_z * math.sin(e)).normalized(); dirs[j][k] = d
            hb = tb.ray_cast(C + d * .4, -d)[0]; hh = th.ray_cast(C + d * .4, -d)[0]
            rb = (hb - C).length if hb else .1; rh = (hh - C).length if hh else rb
            tras = .5 - .5 * math.cos(a)  # 0 na testa, 1 na nuca
            R[j][k] = rb + .005 + .004 * tras + (.55 * tras ** .6) * max(0, min(.03, rh - rb)) + .012 * max(0, math.cos(a)) * math.sin(2 * e)
    for _ in range(3):
        c = [r[:] for r in R]
        for j in range(M):
            for k in range(N):
                n = [c[j][k-1], c[j][(k+1) % N]] + [c[q][k] for q in (j-1, j+1) if 0 <= q < M]
                R[j][k] = .4 * c[j][k] + .6 * sum(n) / len(n)
    vs = [tuple(C + dirs[j][k] * R[j][k]) for j in range(M) for k in range(N)]
    top = len(vs); vs.append(tuple(C + ax_z * (sum(R[-1]) / N)))
    fs, idx = [], []
    for j in range(M):
        for k in range(N):
            k2 = (k + 1) % N; front = k < 6 or k >= N - 6
            fs.append((j*N+k, j*N+k2, (j+1)*N+k2, (j+1)*N+k) if j < M-1 else (j*N+k, j*N+k2, top)); idx.append(1 if front and j < M-2 else 0)
    red, cream = mat('Bone', RED, .8), mat('BoneFrente', CREAM, .8)
    cap = mesh('Leo.bone', vs, fs, [red, cream], rig, .003, idx); weights_bone(cap, 'head')
    # aba curva
    K, D = 21, 7; vs = []
    for q in range(D):
        u = q / (D - 1)
        for i in range(K):
            s = 2 * i / (K - 1) - 1; a = s * math.radians(50); fa = (a / (2 * math.pi) * N) % N; k0 = int(fa); w = fa - k0
            r = R[0][k0] * (1 - w) + R[0][(k0 + 1) % N] * w
            base = C + (ax_x * math.sin(a) - ax_y * math.cos(a)) * (r - .002)
            ext = .072 * math.sqrt(max(0, 1 - abs(s) ** 2.6))
            p = base + (-ax_y) * ext * u; p.z -= .014 * u * u + .016 * (s * s) * u; p.z += .002
            vs.append(tuple(p))
    fs = [(q*K+i, q*K+i+1, (q+1)*K+i+1, (q+1)*K+i) for q in range(D-1) for i in range(K-1)]
    aba = mesh('Leo.bone_aba', vs, fs, [red], rig, .004); weights_bone(aba, 'head')
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.008, location=vs and C + ax_z * (sum(R[-1]) / N + .003), segments=12, ring_count=8)
    bt = bpy.context.object; bt.name = 'Leo.bone_botao'; bt.data.materials.append(red); bpy.ops.object.transform_apply(location=True)
    weights_bone(bt, 'head'); bt.parent = rig; bt.modifiers.new('Armature', 'ARMATURE').object = rig
    # emblema: sol simples na frente do bone
    tc = tree(cap); c0 = C + (-ax_y * math.cos(math.radians(24)) + ax_z * math.sin(math.radians(24))) * .3
    d = (C - c0).normalized(); up = Vector((1, 0, 0)).cross(d).normalized(); up = up if up.z > 0 else -up
    def disc(name, pts, m, off):
        vv = []
        for x, y in [(0, 0)] + pts:
            h = tc.ray_cast(c0 + ax_x * x + up * y, d)[0]; vv.append(tuple(h - d * off))
        n = len(pts); o = mesh(name, vv, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], [m], rig, sub=0); weights_bone(o, 'head')
    gold = mat('Emblema', (.85, .36, .03), .5)
    disc('Leo.sol_raios', [((.021 if i % 2 == 0 else .0145) * math.sin(math.pi * i / 12), (.021 if i % 2 == 0 else .0145) * math.cos(math.pi * i / 12)) for i in range(24)], gold, .0025)
    disc('Leo.sol', [(.0105 * math.sin(math.pi * i / 12), .0105 * math.cos(math.pi * i / 12)) for i in range(24)], mat('EmblemaCentro', RED, .5), .0035)
    # remove o cabelo que ficaria dentro do bone
    bm = bmesh.new(); bm.from_mesh(hair.data); mw = hair.matrix_world
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=mw.inverted() @ (C + ax_z * .006), plane_no=ax_z)
    kill = [v for v in bm.verts if ((mw @ v.co) - C).dot(ax_z) > .0062]
    bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(hair.data); bm.free()
    print('BONE', C, 'cabelo removido', len(kill))

def vestir(body, rig, hair, clothes):
    bpy.context.view_layer.update()
    d = clothes.modifiers.new('Folga', 'DISPLACE'); d.strength = .003; d.mid_level = 0  # evita pele vazando
    clothes.modifiers.move(len(clothes.modifiers) - 1, 0)
    pintar(clothes); avental(clothes, rig, tree(clothes)); bone(body, hair, rig)
