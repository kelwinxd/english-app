import bpy, math
from mathutils import Vector

def meshes():
    return [o for o in bpy.data.objects if o.type == 'MESH' and o.name.startswith('Leo')]

def set_key(name, value, frame=None):
    """Aplica a shape key no corpo e em tudo que acompanha o rosto."""
    for o in meshes():
        k = o.data.shape_keys
        if k and name in k.key_blocks:
            b = k.key_blocks[name]; b.value = value
            if frame is not None: b.keyframe_insert('value', frame=frame)

def clear_face():
    for o in meshes():
        k = o.data.shape_keys
        if not k: continue
        for b in k.key_blocks:
            if b.name.startswith(('viseme_','brow','cheek','eye','jaw','mouth','nose','tongue')): b.value = 0

def studio(res=(720, 720)):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.eevee.taa_render_samples = 32
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('Estudio'); sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value = (0.05, 0.045, 0.05, 1); bg.inputs[1].default_value = 1.0
    def area(n, loc, target, e, size, col):
        l = bpy.data.lights.new(n, 'AREA'); l.energy = e; l.size = size; l.color = col
        o = bpy.data.objects.new(n, l); sc.collection.objects.link(o); o.location = loc
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    t = (0, -0.05, 1.6)
    area('Key', (-1.3, -1.8, 2.3), t, 60, 1.0, (1, .93, .84))
    area('Fill', (1.6, -1.6, 1.6), t, 22, 1.6, (.85, .92, 1))
    area('Rim', (0.9, 1.4, 2.3), t, 70, .7, (1, .75, .5))

def camera(target, dist, lens, dx=0.0, dz=0.0):
    sc = bpy.context.scene
    c = sc.camera
    if not c:
        c = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(c); sc.camera = c
    c.data.lens = lens
    c.location = (target[0] + dx, target[1] - dist, target[2] + dz)
    c.rotation_euler = (Vector(target) - c.location).to_track_quat('-Z', 'Y').to_euler()
