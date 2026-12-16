"""Monta o Leo (bartender) com o MPFB e salva em um .blend proprio.
Uso: blender --background --python build_leo.py -- <saida.blend> [bar|lanchonete]
Requer MPFB 2.0.18+ e os pacotes: makehuman_system_assets, skins02, visemes02, faceunits01.
"""
import bpy, sys, os, importlib, math
from mathutils import Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT = ARGS[0]
ROUPA = ARGS[1] if len(ARGS) > 1 else 'bar'
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_homefile(use_empty=True)
import addon_utils
bpy.context.preferences.use_preferences_save = False  # nao altera as preferencias do usuario
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True, persistent=True)
P = 'bl_ext.user_default.mpfb.services'
sv = importlib.import_module(P)
HS, FS, TS, LS = sv.HumanService, sv.FaceService, sv.TargetService, sv.LocationService
D = LS.get_user_data()
print('DATA', D)
p = lambda *a: os.path.join(D, *a)

macro = TS.get_default_macro_info_dict()
macro.update(gender=1.0, age=0.58, muscle=0.62, weight=0.52, height=0.58, proportions=0.7)
macro['race'] = dict(asian=0.0, caucasian=0.85, african=0.15)
body = HS.create_human(macro_detail_dict=macro)
body.name = 'Leo'
rig = HS.add_builtin_rig(body, 'game_engine')

def add(kind, *path, sub=0, mat='MAKESKIN'):
    o = HS.add_mhclo_asset(p(*path), body, asset_type=kind, subdiv_levels=sub, material_type=mat)
    print('ASSET', o.name, len(o.data.vertices))
    return o

add('Eyes', 'eyes', 'high-poly', 'high-poly.mhclo')
add('Teeth', 'teeth', 'teeth_base', 'teeth_base.mhclo')
add('Tongue', 'tongue', 'tongue01', 'tongue01.mhclo')
add('Eyebrows', 'eyebrows', 'eyebrow001', 'eyebrow001.mhclo')
add('Eyelashes', 'eyelashes', 'eyelashes01', 'eyelashes01.mhclo')
hair = add('Hair', 'hair', 'short02', 'short02.mhclo')
suit = {'bar': 'male_casualsuit03', 'lanchonete': 'male_casualsuit06'}[ROUPA]
clothes = add('Clothes', 'clothes', suit, suit + '.mhclo')
add('Clothes', 'clothes', 'shoes02', 'shoes02.mhclo')
HS.set_character_skin(p('skins', 'middleage_caucasian_male', 'middleage_caucasian_male.mhmat'), body, skin_type='MAKESKIN')

FS.load_targets(body, load_microsoft_visemes=False, load_meta_visemes=True, load_arkit_faceunits=True)
FS.interpolate_targets(body)
if ROUPA == 'lanchonete':
    from uniforme import vestir
    vestir(body, rig, hair, clothes)

for o in bpy.data.objects:
    if o.type == 'MESH':
        k = o.data.shape_keys
        print('MESH', o.name, 'verts', len(o.data.vertices), 'keys', len(k.key_blocks) if k else 0,
              'mods', [(m.name, m.type) for m in o.modifiers], 'mats', [m.name for m in o.data.materials])
print('BONES', [b.name for b in rig.data.bones])
hb = rig.data.bones['head']
print('HEAD', rig.matrix_world @ hb.head_local, rig.matrix_world @ hb.tail_local)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=OUT)
