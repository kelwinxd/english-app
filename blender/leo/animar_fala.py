"""Anima o Leo falando a partir do JSON de visemas.
Uso: blender -b leo.blend --python animar_fala.py -- <fala.json> <pasta_saida> [still f1,f2,.. | video | salvar arq.blend]
"""
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector, Matrix, Quaternion
from leo_common import *
from leo_gestos import *
A = sys.argv[sys.argv.index('--') + 1:]
data = json.load(open(A[0])); OUT = A[1]; MODE = A[2]
FPS = 30
sc = bpy.context.scene
studio((1280, 720)); sc.eevee.taa_render_samples = 16
sc.render.fps = FPS

# ---------- fala ----------
# visema do Windows (0-21) -> {shape key: peso}
V = {1:{'viseme_aa':.6}, 2:{'viseme_aa':1}, 3:{'viseme_O':.9,'jawOpen':.18,'mouthFunnel':.25}, 4:{'viseme_E':.85,'jawOpen':.08},
 5:{'viseme_RR':.8}, 6:{'viseme_I':.8}, 7:{'viseme_U':.8,'mouthPucker':.65,'mouthFunnel':.2}, 8:{'viseme_O':1,'mouthFunnel':.3,'jawOpen':.12},
 9:{'viseme_aa':.9}, 10:{'viseme_O':1}, 11:{'viseme_aa':1}, 12:{'viseme_aa':.3}, 13:{'viseme_RR':.8,'mouthPucker':.25},
 14:{'viseme_nn':.8,'jawOpen':.08}, 15:{'viseme_SS':.9}, 16:{'viseme_CH':1,'mouthFunnel':.25}, 17:{'viseme_TH':1,'tongueOut':.07,'jawOpen':.08},
 18:{'viseme_FF':1}, 19:{'viseme_DD':.75}, 20:{'viseme_kk':.65}, 21:{'viseme_PP':1}}
ev = [list(e) for e in data['visemes']]
seg = []
i = 0
while i < len(ev):
    j = i
    while j + 1 < len(ev) and abs(ev[j+1][0] - ev[i][0]) < 1e-3: j += 1
    end = ev[j+1][0] if j + 1 < len(ev) else ev[i][0] + ev[i][1]
    n = j - i + 1
    for k in range(n):  # ditongos chegam no mesmo instante: divide o intervalo
        seg.append((ev[i][0] + (end - ev[i][0]) * k / n, ev[i][0] + (end - ev[i][0]) * (k + 1) / n, ev[i+k][2]))
    i = j + 1
DUR = seg[-1][1] + .55
LAST = int(DUR * FPS)
sc.frame_start, sc.frame_end = 1, LAST
ss = lambda x: (lambda c: c * c * (3 - 2 * c))(max(0., min(1., x)))
def mouth(t):
    out, close = {}, 0.
    for s, e, v in seg:
        if v == 0: continue
        e = min(e, s + .24)
        w = ss((t - (s - .055)) / .075) * (1 - ss((t - (e - .025)) / .08))
        if w <= 0: continue
        if v in (21, 18): close = max(close, w)
        for k, x in V[v].items(): out[k] = out.get(k, 0) + w * x * (1 if v in (21, 18) else 0.999)
    tot = sum(x for k, x in out.items() if k.startswith('viseme_'))
    if tot > 1: out = {k: x / tot for k, x in out.items()}
    if close:  # P/B/M e F/V precisam mesmo encostar
        for k in out:
            if k not in ('viseme_PP', 'viseme_FF'): out[k] *= 1 - .85 * close
    return out
keys = sorted({k for d in V.values() for k in d})
W = {}
for t, w in data['words']: W.setdefault(w, t)
bump = lambda t, c, up, hold, dn: ss((t - c + up) / up) * (1 - ss((t - c - hold) / dn))
blinks = [.75, 2.3, 3.05, 4.75, 6.2, 7.0]
for f in range(1, LAST + 1):
    t = (f - 1) / FPS
    m = mouth(t)
    for k in keys: set_key(k, m.get(k, 0), f)
    talk = min(1, sum(m.values()))
    smile = .65 - .28 * talk
    brow = .12 + .55 * bump(t, W['Hey'], .12, .25, .4) + .6 * bump(t, W['What'], .15, .5, .4) + .4 * bump(t, W['five'], .12, .25, .4)
    bl = max(bump(t, b, .07, .03, .12) for b in blinks)
    face = {'mouthSmileLeft': smile, 'mouthSmileRight': smile * .9, 'cheekSquintLeft': smile * .5, 'cheekSquintRight': smile * .5,
            'browInnerUp': brow * .6, 'browOuterUpLeft': brow, 'browOuterUpRight': brow * .85, 'eyeBlinkLeft': bl, 'eyeBlinkRight': bl}
    for k, x in face.items(): set_key(k, x, f)

# ---------- corpo ----------
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
B = rig.data.bones; PB = rig.pose.bones
for pb in PB: pb.rotation_mode = 'QUATERNION'
usar(rig)
w = W
T = {'r': [(0, wave(.02)), (.13, wave(-.12)), (.33, wave(.16)), (.53, wave(-.12)), (.70, wave(.08)), (w['Tipsy']-.10, OPEN['r']), (w['Owl']+.15, OPEN['r']),
           (w['What']-.25, REST['r']), (w['pour']-.02, ASK['r']), (w['tonight']+.2, ASK['r']), (4.95, REST['r']),
           (w["that's"]-.05, REST['r']), (w['five']+.02, FIVE['r']), (w['bucks']+.28, FIVE['r']), (w['bucks']+.85, REST['r'])],
     'l': [(0, REST['l']), (w['welcome']-.02, REST['l']), (w['Tipsy']-.02, OPEN['l']), (w['Owl']+.12, OPEN['l']), (w['What']-.15, REST['l'])]}
prev = {}
def keyq(b, q, f):
    if b in prev and prev[b].dot(q) < 0: q = -q
    prev[b] = q.copy(); PB[b].rotation_quaternion = q; PB[b].keyframe_insert('rotation_quaternion', frame=f)
for s, L in T.items():
    for t, a in L:
        for b, q in arm_pose(s, *a).items(): keyq(b, q, 1 + t * FPS)
for f in range(1, LAST + 1, 2):
    t = (f - 1) / FPS
    nod = sum(a * bump(t, W[x] + .05, .12, .03, .22) for x, a in (('Hey', -4), ('welcome', 3), ('Tipsy', 4), ('pour', 4), ('tonight', 3), ('think', 2), ('five', 5), ('bucks', 3)))
    ask = bump(t, W['What'], .3, 1.2, .5); op = bump(t, W['Tipsy'], .3, .4, .5)
    sway = math.sin(t * 1.3); s2 = math.sin(t * 2.1 + 1)
    keyq('head', rot_char('head', nod + .8 * s2, 5 * ask - 2.5 * op, 2.5 * sway), f)
    keyq('neck_01', rot_char('neck_01', nod * .4, 2 * ask, 1.2 * sway), f)
    keyq('spine_03', rot_char('spine_03', .6 * math.sin(t * 1.7) + 1.5 * ask, 0, -2.5 * op + .6 * sway), f)
    keyq('spine_01', rot_char('spine_01', 2.0 * ask, .7 * sway, 0), f)

# ---------- bar ----------
def mat(n, col, rough=.5, emit=0, metal=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = emit
    return m
def box(n, loc, size, m):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.name = n; o.scale = size; o.data.materials.append(m); return o
def cyl(loc, r, h, m):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, vertices=20); o = bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
wood = mat('Madeira', (.10, .035, .015), .32); dark = mat('Parede', (.035, .018, .014), .8)
box('Balcao', (0, -.56, 1.0), (4, .66, .06), wood); box('BalcaoFrente', (0, -.60, .45), (4, .5, .94), dark)
box('Parede', (0, 1.75, 1.4), (6, .1, 3.2), dark)
import random; random.seed(4)
cols = [(.5,.16,.03), (.05,.22,.08), (.55,.36,.10), (.35,.03,.03), (.12,.25,.4), (.6,.5,.35)]
ms = [mat(f'Garrafa{i}', tuple(x * .5 for x in c), .12, .05) for i, c in enumerate(cols)]
glow = mat('LuzPrateleira', (1, .50, .16), .5, 5)
for z in (1.05, 1.5, 1.95):
    box('Prateleira', (0, 1.5, z), (5, .28, .035), wood); box('Led', (0, 1.66, z + .03), (5, .015, .015), glow)
    x = -2.3
    while x < 2.3:
        h = random.uniform(.2, .3); r = random.uniform(.032, .045); m = random.choice(ms)
        cyl((x, 1.5, z + .02 + h / 2), r, h, m); cyl((x, 1.5, z + h + .06), r * .38, .1, m); x += random.uniform(.11, .2)
for x in (-1.15, 1.2):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.07, location=(x, .9, 2.12)); bpy.context.object.data.materials.append(mat('Lampada', (1, .62, .28), .5, 9))
CLOSE = 'close' in A
if CLOSE:
    sc.render.resolution_x = sc.render.resolution_y = 720
    camera((0, -.1, 1.70), 1.15, 80, dx=.16)
else:
    camera((0, -.05, 1.43), 2.6, 50, dx=.14, dz=.12)
cam = sc.camera.data; cam.dof.use_dof = True; cam.dof.focus_distance = 1.08 if CLOSE else 2.38; cam.dof.aperture_fstop = 4.0 if CLOSE else 1.8

if MODE == 'still':
    for f in map(int, A[3].split(',')):
        sc.frame_set(f); sc.render.filepath = f'{OUT}/s_{f:04d}.png'; bpy.ops.render.render(write_still=True)
elif MODE == 'video':
    sc.render.filepath = f'{OUT}/f_'; bpy.ops.render.render(animation=True)
elif MODE == 'salvar':
    bpy.ops.wm.save_as_mainfile(filepath=A[3], copy=True)
print('OK quadros', LAST, 'duracao', round(DUR, 2))
