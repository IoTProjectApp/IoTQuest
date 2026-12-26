"""Who the game's people are: their build, face, skin, hair and clothes, and the expressions every
face can make. Files are named as they lie in the CC0 asset packs."""

SYS = 'makehuman_system_assets'
_unit = lambda n: f'faceunits01/files/targets/faceunits/{n}.target'
_say = lambda n: f'visemes01/files/targets/visemes/{n}.target'
both = lambda n, k: {_unit(n + 'Left'): k, _unit(n + 'Right'): k}

EXPRESSIONS = {
    'blink': both('eyeBlink', 1),
    'smile': {**both('mouthSmile', 0.8), **both('cheekSquint', 0.5), **both('eyeSquint', 0.25)},
    'browUp': {_unit('browInnerUp'): 0.7, **both('browOuterUp', 0.7)},
    'browDown': both('browDown', 0.9),
    'frown': {**both('mouthFrown', 0.7), _unit('mouthShrugLower'): 0.3},
    'aa': {_say('aa_ah_ax_01'): 1},
    'ee': {_say('y_iy_ih_ix_06'): 1},
    'oo': {_say('w_uw_07'): 1},
    'oh': {_say('ow_08'): 1},
    'mm': {_say('p_b_m_21'): 1},
    'ff': {_say('f_v_18'): 1},
}

suit = lambda n: (SYS, f'clothes/{n}/{n}.mhclo')
hair = lambda n: (SYS, f'hair/{n}/{n}.mhclo')
skin = lambda n, f: (SYS, f'skins/{n}/{f}')
brow = lambda n: (SYS, f'eyebrows/eyebrow{n:03d}/eyebrow{n:03d}.mhclo')

pack = lambda p, n, f=None: (p, f'clothes/{n}/{f or n}.mhclo')
more_hair = lambda n: ('hair01', f'hair/{n}/{n}.mhclo')
SKINS = {
    # name: (a woman's file, a man's)
    'young_caucasian': ('young_lightskinned_female_diffuse', 'young_lightskinned_male_diffuse'),
    'young_african': ('young_darkskinned_female_diffuse', 'young_darkskinned_male_diffuse'),
    'young_asian': ('young_lightskinned_female_diffuse3', 'young_lightskinned_male_diffuse3'),
    'middleage_caucasian': ('middleage_lightskinned_female_diffuse', 'middleage_lightskinned_male_diffuse'),
    'middleage_african': ('middleage_darkskinned_female_diffuse', 'middleage_darkskinned_male_diffuse'),
    'middleage_asian': ('middleage_lightskinned_female_diffuse2', 'middleage_lightskinned_male_diffuse2'),
    'old_caucasian': ('old_lightskinned_female_diffuse', 'old_lightskinned_male_diffuse'),
}


def skin_of(kind, woman):
    return skin(f"{kind}_{'female' if woman else 'male'}", SKINS[kind][0 if woman else 1] + '.png')


def person(woman, age, race, kind, build, eyes, brows, own_hair, clothes, face=None, tone=None, height=0.5, **more):
    """race: how much of each kind of face; build: (muscle, weight)."""
    return {
        'body': dict(
            gender=0 if woman else 1,
            age=age,
            muscle=build[0],
            weight=build[1],
            height=height,
            proportions=0.7,
            race=race,
            cup=0.42 if woman else None,
        ),
        'face': face or {},
        'skin': {'from': skin_of(kind, woman), 'tone': tone},
        'eyes': eyes,
        'brows': brows,
        'hair': own_hair,
        'clothes': clothes,
        **more,
    }


CASUAL, FEMALE = suit('male_casualsuit04'), suit('female_casualsuit01')
WORK = suit('male_casualsuit01')
SWEATER = pack('shirts01', 'toigo_fisherman_sweater')
POLO = pack('shirts01', 'namuhekam_male_polo_shirt')
CARGO, WOOL = pack('pants01', 'cortu_cargo_pants'), pack('pants01', 'toigo_wool_pants')
SUIT = pack('suits01', 'toigo_male_suit_3')
BOOTS = pack('shoes01', 'toigo_ankle_boots_male')

CAST = {
    # ---- Men ------------------------------------------------------------------------------------
    'Brian': person(
        False, 34, {'caucasian': 1}, 'young_caucasian', (0.6, 0.55), 'blue',
        {'from': brow(3), 'colour': '#4a3220'}, {'from': more_hair('culturalibre_hair_02'), 'colour': '#5b3d27'},
        [
            {'piece': 'Sneakers', 'from': suit('shoes06')},
            {'piece': 'Pants', 'from': CASUAL, 'parts': [0]},
            {'piece': 'Shirt', 'from': CASUAL, 'parts': [1], 'colour': '#5b7f95', 'make': 'plain', 'folds': 0.7},
        ],
        {'nose/nose-hump-incr': 0.25, 'chin/chin-width-incr': 0.3, 'head/head-square': 0.25},
        height=0.55, tone='#dba684',
    ),
    'Bryce': person(
        False, 21, {'asian': 0.8, 'caucasian': 0.2}, 'young_asian', (0.55, 0.42), 'brown',
        {'from': brow(4), 'colour': '#17120f'}, {'from': more_hair('culturalibre_hair_06'), 'colour': '#1b1614'},
        [
            {'piece': 'Socks', 'from': suit('shoes05'), 'parts': [2, 3], 'colour': '#eceae4'},
            {'piece': 'Sneakers', 'from': suit('shoes05'), 'parts': [0, 1]},
            {'piece': 'Shorts', 'from': WOOL, 'cut': (1, -3.3), 'colour': '#8a7b62', 'make': 'dyed', 'folds': 1},
            {'piece': 'Shirt', 'from': POLO, 'colour': '#8fb3c4', 'make': 'plain', 'folds': 0.6},
        ],
        {'head/head-oval': 0.4, 'cheek/*cheek-bones-incr': 0.3},
        height=0.55, tone='#dcab84',
    ),
    'Josh': person(
        False, 38, {'caucasian': 0.7, 'african': 0.15, 'asian': 0.15}, 'middleage_caucasian', (0.68, 0.56), 'brown',
        {'from': brow(9), 'colour': '#241812'}, {'from': more_hair('culturalibre_hair_05'), 'colour': '#2a1d15'},
        [
            {'piece': 'Shoes', 'from': BOOTS, 'colour': '#5a4231'},
            {'piece': 'Pants', 'from': WORK, 'split': ('below', 1.55), 'colour': '#4a4d52'},
            {'piece': 'Shirt', 'from': WORK, 'split': ('above', 1.55), 'colour': '#6f7f86'},
        ],
        {'nose/nose-scale-vert-incr': 0.25, 'chin/chin-prominent-incr': 0.3, 'head/head-rectangular': 0.35},
        tone='#cf9a76', height=0.6, stubble=0.55,
    ),
    'Alex': person(
        False, 30, {'african': 0.9, 'caucasian': 0.1}, 'young_african', (0.6, 0.45), 'brown',
        {'from': brow(4), 'colour': '#120d0b'}, {'from': hair('short01'), 'colour': '#1a1412'},
        [
            {'piece': 'Shoes', 'from': suit('shoes01')},
            {'piece': 'Pants', 'from': suit('male_casualsuit03'), 'parts': [1], 'colour': '#38475e'},
            {'piece': 'Shirt', 'from': suit('male_casualsuit03'), 'parts': [0], 'colour': '#c9d3da', 'contrast': 0.35},
        ],
        {'head/head-oval': 0.4, 'cheek/*cheek-bones-incr': 0.4},
        height=0.58, tone='#7a4a33', stubble=0.3,
    ),
    'Adam': person(
        False, 27, {'caucasian': 0.55, 'asian': 0.35, 'african': 0.1}, 'young_caucasian', (0.52, 0.5), 'brownlight',
        {'from': brow(8), 'colour': '#1d1511'}, {'from': hair('short02'), 'colour': '#241a15'},
        [
            {'piece': 'Sneakers', 'from': suit('shoes05')},
            {'piece': 'Pants', 'from': suit('male_elegantsuit01'), 'parts': [1], 'colour': '#7a6d58', 'folds': 1},
            {'piece': 'Sweater', 'from': SWEATER, 'colour': '#7d3f38'},
        ],
        {'nose/nose-volume-incr': 0.25, 'mouth/mouth-lowerlip-volume-incr': 0.3, 'head/head-round': 0.3},
        tone='#b98460', height=0.5, stubble=0.35,
    ),
    'James': person(
        False, 47, {'caucasian': 1}, 'middleage_caucasian', (0.55, 0.62), 'grey',
        {'from': brow(3), 'colour': '#6a5646'}, {'from': hair('short04'), 'colour': '#8a7a6a'},
        [
            {'piece': 'Shoes', 'from': BOOTS, 'colour': '#4a3426'},
            {'piece': 'Pants', 'from': suit('male_casualsuit05'), 'parts': [1], 'colour': '#55504a'},
            {'piece': 'Shirt', 'from': suit('male_casualsuit05'), 'parts': [2, 3], 'colour': '#a9b7bf'},
            {'piece': 'Jacket', 'from': suit('male_casualsuit05'), 'parts': [0], 'colour': '#6b6f57'},
        ],
        {'head/head-square': 0.4, 'nose/nose-point-width-incr': 0.3, 'eyes/*eye-bag-incr': 0.3},
        height=0.52, tone='#d8a486', stubble=0.4,
    ),
    'Leonard': person(
        False, 68, {'caucasian': 1}, 'old_caucasian', (0.42, 0.6), 'lightblue',
        {'from': brow(4), 'colour': '#a8a29a'}, {'from': hair('short04'), 'colour': '#c9c5bd'},
        [
            {'piece': 'Shoes', 'from': suit('shoes01'), 'colour': '#5b3a26'},
            {'piece': 'Pants', 'from': suit('male_casualsuit05'), 'parts': [1], 'colour': '#5d5548', 'folds': 0.6},
            {'piece': 'Collar', 'from': SUIT, 'parts': [2], 'colour': '#e8e6df'},
            {'piece': 'Sweater', 'from': SWEATER, 'colour': '#5c7265'},
        ],
        {'ears/*ear-scale-incr': 0.4, 'nose/nose-scale-depth-incr': 0.3},
        height=0.45, tone='#dcae93',
    ),
    'Chad': person(
        False, 44, {'african': 0.75, 'caucasian': 0.25}, 'middleage_african', (0.6, 0.55), 'brown',
        {'from': brow(4), 'colour': '#15100d'}, {'from': hair('short04'), 'colour': '#1a1512'},
        [
            {'piece': 'Shoes', 'from': suit('shoes04')},
            {'piece': 'Pants', 'from': suit('male_elegantsuit01'), 'parts': [1], 'colour': '#3f8f8c', 'make': 'plain', 'folds': 0.6},
            {'piece': 'Shirt', 'from': CASUAL, 'parts': [1], 'colour': '#3f8f8c', 'make': 'plain', 'folds': 0.6},
        ],
        {'head/head-square': 0.3},
        height=0.56, tone='#8a5a40', stubble=0.5,
    ),
    # ---- Women ----------------------------------------------------------------------------------
    'Sophie': person(
        True, 24, {'caucasian': 1}, 'young_caucasian', (0.48, 0.42), 'green',
        {'from': brow(10), 'colour': '#7a5836'}, {'from': hair('ponytail01'), 'colour': '#8f6840'},
        [
            {'piece': 'Socks', 'from': suit('shoes05'), 'parts': [2, 3], 'colour': '#f1efe9'},
            {'piece': 'Sneakers', 'from': suit('shoes05'), 'parts': [0, 1]},
            {'piece': 'Cloth', 'from': pack('dress01', 'toigo_shift_dress'), 'colour': '#6f86a8', 'make': 'plain', 'folds': 0.8, 'thin': 0.45},
        ],
        {'head/head-oval': 0.4, 'nose/nose-point-up': 0.3},
        height=0.5, tone='#e2b094',
    ),
    'Kate': person(
        True, 31, {'caucasian': 0.55, 'asian': 0.4, 'african': 0.05}, 'young_caucasian', (0.5, 0.46), 'brown',
        {'from': brow(11), 'colour': '#1c1410'}, {'from': more_hair('rehmanpolanski_hair_bun_brown'), 'colour': '#231914'},
        [
            {'piece': 'Shoes', 'from': pack('shoes01', 'toigo_mj_cloth_shoes')},
            {'piece': 'Pants', 'from': FEMALE, 'parts': [1], 'colour': '#3c4450'},
            {'piece': 'Shirt', 'longer': 0.45, 'from': suit('female_elegantsuit01'), 'parts': [0], 'colour': '#4f8a86', 'contrast': 0.3},
        ],
        {'nose/nose-hump-incr': 0.2, 'mouth/mouth-lowerlip-volume-incr': 0.3},
        tone='#a86d45', height=0.46,
    ),
    'Megan': person(
        True, 27, {'caucasian': 1}, 'young_caucasian', (0.52, 0.45), 'brownlight',
        {'from': brow(12), 'colour': '#4a2f1d'}, {'from': hair('ponytail01'), 'colour': '#5a3520'},
        [
            {'piece': 'Sneakers', 'from': suit('shoes02')},
            {'piece': 'Pants', 'from': FEMALE, 'parts': [1], 'colour': '#5a6470'},
            {'piece': 'Shirt', 'from': FEMALE, 'parts': [0], 'colour': '#c8d2cf', 'make': 'plain', 'folds': 1},
        ],
        {'head/head-round': 0.25, 'cheek/*cheek-volume-incr': 0.25},
        height=0.52, tone='#e0ad8f',
    ),
    'Elizabeth': person(
        True, 42, {'caucasian': 1}, 'middleage_caucasian', (0.48, 0.5), 'grey',
        {'from': brow(11), 'colour': '#4b3423'}, {'from': more_hair('toigo_blunt_bob'), 'colour': '#6b452b'},
        [
            {'piece': 'Heels', 'from': pack('shoes01', 'toigo_ankle_boots_female'), 'colour': '#5a3d2e'},
            {'piece': 'Pants', 'from': FEMALE, 'parts': [1], 'colour': '#2f3a4d'},
            {'piece': 'Shirt', 'from': suit('female_elegantsuit01'), 'parts': [0], 'colour': '#e6dccb', 'contrast': 0.25},
        ],
        {'head/head-rectangular': 0.2, 'nose/nose-scale-vert-incr': 0.2},
        height=0.5, tone='#dfad92',
    ),
    'Martha': person(
        True, 58, {'african': 0.85, 'caucasian': 0.15}, 'middleage_african', (0.45, 0.62), 'brown',
        {'from': brow(10), 'colour': '#2b2320'}, {'from': hair('short01'), 'colour': '#77706a'},
        [
            {'piece': 'Heels', 'from': pack('shoes01', 'toigo_ankle_boots_female'), 'colour': '#2a2622'},
            {'piece': 'Pants', 'from': pack('suits01', 'toigo_female_double-breasted_suit'), 'parts': [0], 'colour': '#4a4660'},
            {'piece': 'Shirt', 'from': pack('suits01', 'toigo_female_double-breasted_suit'), 'parts': [2, 4], 'colour': '#efe9df'},
            {'piece': 'Suit', 'from': pack('suits01', 'toigo_female_double-breasted_suit'), 'parts': 'rest', 'but': [0, 2, 3, 4], 'colour': '#4a4660'},
        ],
        {'head/head-round': 0.4},
        height=0.42, tone='#80523a',
    ),
    'Jody': person(
        True, 29, {'african': 0.45, 'caucasian': 0.55}, 'young_african', (0.5, 0.44), 'brownlight',
        {'from': brow(12), 'colour': '#1c1411'}, {'from': more_hair('cortu_strawberry_cloud_hair'), 'colour': '#2c1d16'},
        [
            {'piece': 'Sneakers', 'from': suit('shoes05')},
            {'piece': 'Pants', 'from': FEMALE, 'parts': [1]},
            {'piece': 'Sweater', 'from': SWEATER, 'colour': '#c58f4a'},
        ],
        {'head/head-oval': 0.3},
        tone='#94603f', height=0.5,
    ),
    'Shannon': person(
        True, 22, {'caucasian': 1}, 'young_caucasian', (0.58, 0.4), 'bluegreen',
        {'from': brow(10), 'colour': '#8a4a24'}, {'from': more_hair('elvs_french_braid_variation'), 'colour': '#7a4526', 'contrast': 0.4},
        [
            {'piece': 'Socks', 'from': suit('shoes06'), 'parts': [2, 3], 'colour': '#f3f1ec'},
            {'piece': 'Shoes', 'from': suit('shoes06'), 'parts': [0, 1]},
            {'piece': 'Shorts', 'from': FEMALE, 'parts': [1], 'cut': (1, -2.2)},
            {'piece': 'Shirt', 'from': FEMALE, 'parts': [0], 'colour': '#e3e6e3', 'make': 'plain', 'folds': 1},
        ],
        {'nose/nose-point-up': 0.35, 'head/head-triangular': 0.2},
        height=0.55, tone='#e6b79c', skin_file=('skins01', 'skins/toigo_light_skin_female_freckles'),
    ),
    'Louise': person(
        True, 38, {'asian': 0.75, 'caucasian': 0.25}, 'middleage_asian', (0.48, 0.42), 'brown',
        {'from': brow(11), 'colour': '#17110e'}, {'from': more_hair('toigo_inverted_bob'), 'colour': '#1d1715'},
        [
            {'piece': 'Heels', 'from': pack('shoes01', 'toigo_ballet_flats'), 'thin': 0.35},
            {'piece': 'Skirt', 'from': pack('suits01', 'toigo_female_suit'), 'pick': 'bottom', 'colour': '#39404e'},
            {'piece': 'Shirt', 'from': pack('suits01', 'toigo_female_suit'), 'pick': 'shirt', 'colour': '#f1ece4'},
            {'piece': 'Suit', 'from': pack('suits01', 'toigo_female_suit'), 'pick': 'suit', 'colour': '#39404e'},
        ],
        {'head/head-oval': 0.4},
        height=0.45, tone='#ddb08c',
    ),
    'Jennifer': person(
        True, 25, {'caucasian': 0.8, 'asian': 0.2}, 'young_caucasian', (0.62, 0.44), 'blue',
        {'from': brow(10), 'colour': '#6b4526'}, {'from': hair('braid01'), 'colour': '#a8804e', 'contrast': 0.4},
        [
            {'piece': 'Shorts', 'from': suit('female_sportsuit01'), 'parts': [1], 'cut': (1, -2.2), 'colour': '#c22a2a', 'contrast': 0.25},
            {'piece': 'Shirt', 'from': FEMALE, 'parts': [0], 'colour': '#c42a2a', 'make': 'plain', 'folds': 0.7},
        ],
        {'head/head-oval': 0.3},
        tone='#d8a37e', height=0.6,
    ),
}
