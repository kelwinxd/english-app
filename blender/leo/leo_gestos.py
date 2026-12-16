"""Poses de braco e cabeca do Leo, usadas no video e na exportacao para a web."""
import math
from mathutils import Vector, Matrix, Quaternion

B = None  # ossos do esqueleto; definido por usar(rig)
def usar(rig):
    global B
    B = rig.data.bones
    for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'

R3 = lambda b: B[b].matrix_local.to_3x3()
pos = lambda b: B[b].head_local.copy()
def frame3(d, n):
    d = d.normalized(); n = (n - d * n.dot(d)).normalized()
    return Matrix((d, n, d.cross(n))).transposed()
def arm_pose(s, up, fo, ha, palm, curl):
    """Direcoes no espaco do personagem (frente = -Y). Devolve quaternions locais."""
    up, fo, ha, palm = (Vector(x).normalized() for x in (up, fo, ha, palm))
    u, l, h = f'upperarm_{s}', f'lowerarm_{s}', f'hand_{s}'
    du, dl = pos(l) - pos(u), pos(h) - pos(l)
    dh = pos(f'middle_01_{s}') - pos(h)
    side = 1 if s == 'l' else -1
    n0 = (pos(f'index_01_{s}') - pos(h)).cross(pos(f'pinky_01_{s}') - pos(h)).normalized()
    if n0.dot(Vector((-side, 0, -1))) < 0: n0 = -n0
    Ru = du.normalized().rotation_difference(up).to_matrix()
    Rh = frame3(ha, palm) @ frame3(dh, n0).inverted()
    a = dl.normalized().rotation_difference(fo)
    full = (frame3(fo, palm) @ frame3(dl, n0).inverted()).to_quaternion()
    Rl = a.slerp(full, .6).to_matrix()
    q, par = {}, Matrix.Identity(3)
    for b, R in ((u, Ru), (l, Rl), (h, Rh)):
        q[b] = (R3(b).inverted() @ par.inverted() @ R @ R3(b)).to_quaternion(); par = R
    for fn in ('index', 'middle', 'ring', 'pinky'):
        for j in (1, 2, 3):
            b = f'{fn}_0{j}_{s}'
            d = (B[b].tail_local - B[b].head_local).normalized()
            ax = R3(b).inverted() @ d.cross(n0).normalized()
            q[b] = Quaternion(ax, math.radians(curl * (1 if j < 3 else .7)))
    return q
REST = {'r': ((-.22,-.22,-1), (.30,-1,-.28), (.35,-1,-.12), (0,-.1,-1), 22), 'l': ((.22,-.22,-1), (-.30,-1,-.28), (-.35,-1,-.12), (0,-.1,-1), 22)}
def wave(x): return ((-.55,-.30,-.75), (-.22+x,-.30,1), (-.12+x*1.5,-.12,1), (0,-1,-.05), 6)
OPEN = {'r': ((-.36,-.35,-.9), (-.55,-.95,.14), (-.75,-.85,.05), (.1,-.35,1), 12), 'l': ((.34,-.3,-.9), (.48,-.95,.10), (.7,-.85,.0), (-.1,-.35,1), 14)}
ASK = {'r': ((-.25,-.40,-.9), (.05,-1,.22), (.0,-1,.10), (.15,-.15,1), 14)}
FIVE = {'r': ((-.42,-.45,-.75), (-.10,-.45,1), (-.05,-.15,1), (.05,-1,0), 2)}
def rot_char(b, rx, ry, rz):  # graus, eixos do personagem
    R = Matrix.Rotation(math.radians(rz), 3, 'Z') @ Matrix.Rotation(math.radians(ry), 3, 'Y') @ Matrix.Rotation(math.radians(rx), 3, 'X')
    return (R3(b).inverted() @ R @ R3(b)).to_quaternion()
