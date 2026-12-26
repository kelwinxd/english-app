"""Ficha de cada personagem das ocasiões: corpo, roupa, cabelo e cores (sRGB 0-255)."""

FICHAS = {
    # Entrevista: homem de terno azul-claro, atrás da mesa.
    'daniel': dict(
        corpo=dict(gender=1.0, age=0.60, muscle=0.55, weight=0.50, height=0.60, proportions=0.75),
        etnia=dict(asian=0.0, caucasian=0.8, african=0.2),
        pele='middleage_caucasian_male', cabelo='short01', cor_cabelo=(40, 32, 28),
        sobrancelha='eyebrow012', cilios='eyelashes01',
        roupa='male_elegantsuit01', cor_roupa=(150, 184, 216),
        rosto={'head/head-rectangular': .5, 'chin/chin-prominent-incr': .35, 'nose/nose-hump-incr': .35, 'nose/nose-scale-vert-incr': .3,
               'mouth/mouth-scale-horiz-incr': .25, 'eyes/*-eye-bag-incr': .25, 'forehead/forehead-temple-decr': .2},
    ),
    # Trabalho/vendas: camisa social rosa-claro, cabelo arrumado, barba feita.
    'ryan': dict(
        corpo=dict(gender=1.0, age=0.53, muscle=0.62, weight=0.48, height=0.60, proportions=0.9),
        etnia=dict(asian=0.1, caucasian=0.75, african=0.15),
        pele='young_caucasian_male', cabelo='short04', cor_cabelo=(44, 30, 22),
        sobrancelha='eyebrow001', cilios='eyelashes01',
        roupa='male_casualsuit03', cor_roupa=(246, 204, 212),
        rosto={'head/head-oval': .45, 'chin/chin-cleft-incr': .4, 'nose/nose-scale-horiz-decr': .35, 'eyes/*-eye-scale-incr': .25,
               'mouth/mouth-angles-up': .3, 'mouth/mouth-lowerlip-volume-incr': .3, 'cheek/*-cheek-bones-incr': .3},
    ),
    # Trabalho/marketing: ruiva de 26 anos, de óculos, camisa vinho aberta sobre blusa branca.
    'emma': dict(
        corpo=dict(gender=0.0, age=0.505, muscle=0.45, weight=0.50, height=0.56, proportions=0.95, cupsize=0.45, firmness=0.6),
        etnia=dict(asian=0.0, caucasian=1.0, african=0.0),
        pele='young_caucasian_female2', cabelo='long01', cor_cabelo=(112, 42, 20),
        mechas=((74, 30, 14), (158, 66, 26), (222, 124, 62)),  # raiz, meio, luz
        sobrancelha='eyebrow006', cilios='eyelashes03', cor_sobrancelha=(72, 38, 24), iris='green_eye.png', maquiagem=True,
        roupa='female_elegantsuit01', cor_roupa=(112, 22, 44), blusa='female_casualsuit01', cor_blusa=(242, 238, 232), joias=True,
        oculos=True, cor_oculos=(.24, .062, .026), oculos_medida=(.0272, .0222, .0021),
        rosto={'head/head-oval': .6, 'chin/chin-width-decr': .35, 'chin/chin-height-decr': .3, 'nose/nose-scale-vert-decr': .35,
               'nose/nose-scale-horiz-decr': .45, 'nose/nose-point-up': .35, 'eyes/*-eye-scale-incr': .45, 'eyes/*-eye-height2-incr': .25,
               'mouth/mouth-lowerlip-volume-incr': .6, 'mouth/mouth-upperlip-volume-incr': .45, 'mouth/mouth-angles-up': .15,
               'cheek/*-cheek-volume-incr': .4, 'cheek/*-cheek-bones-incr': .4, 'neck/neck-scale-horiz-decr': .3},
    ),
    # Bar: barman de 45 anos e 90 kg, de barba e coque.
    'frank': dict(
        corpo=dict(gender=1.0, age=0.655, muscle=0.55, weight=0.95, height=0.60, proportions=0.45),
        etnia=dict(asian=0.0, caucasian=0.85, african=0.15),
        pele='middleage_caucasian_male', cabelo='ponytail01', cor_cabelo=(84, 66, 54), coque=True, barba=(74, 56, 44),
        sobrancelha='eyebrow009', cilios='eyelashes01',
        roupa='male_casualsuit03', cor_roupa=(58, 62, 72), avental=True,
        rosto={'head/head-round': .7, 'head/head-fat-incr': .7, 'neck/neck-double-incr': .55, 'nose/nose-volume-incr': .55,
               'nose/nose-point-width-incr': .4, 'chin/chin-width-incr': .4, 'cheek/*-cheek-volume-incr': .5, 'eyes/*-eye-bag-incr': .5,
               'stomach/stomach-tone-decr': .5, 'mouth/mouth-laugh-lines-in': .4},
    ),
}
