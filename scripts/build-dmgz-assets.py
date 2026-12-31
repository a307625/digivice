#!/usr/bin/env python3
"""Build all Digital Monster COLOR Godzilla 70th Edition (dmc-godzilla) assets:
- 34 official 16x16 color character sprites (idle0, idle1, expressions) + 32x16 cut-ins
- Egg, G-Cell Fragment, M.O.G.E.R.A., Anti-G weapons, and 8x8 colored projectiles
- 2 pixel-art shells (WARGREYMON: "G" EROSION MODE COLOR & CLASSIC COLOR) at 1334x926
- 4-tier G-Cell 96x96 pixel-art backgrounds (Lv1 Wilderness, Lv2 Ocean, Lv3 Seaside, Lv4 City) x day/dusk/night + Area 1/F unlock BGs

Strictly isolated: writes ONLY to assets/user-sprites/dmc-godzilla/,
assets/user-sprites/backgrounds/dmgz_*.png, and icons/shell/dmc-gz-*.webp.
"""
import collections
import math
import os
from PIL import Image, ImageDraw

REPO = '/home/box/.gemini/antigravity/scratch/digivice'
SHEET_628317 = '/workspace/dmgz-assets/628317.png'
RAW = '/home/box/.gemini/antigravity/brain/47efad2d-5bc8-45dd-b63f-10d10fc9ec44/scratch/dmgz_raw'
OUT_SPR = os.path.join(REPO, 'assets/user-sprites/dmc-godzilla')
OUT_BG = os.path.join(REPO, 'assets/user-sprites/backgrounds')
OUT_SHELL = os.path.join(REPO, 'icons/shell')
REF_SHELL = os.path.join(REPO, 'icons/shell/dm1997-v1.webp')
PREVIEW_DIR = '/home/box/.gemini/antigravity/brain/47efad2d-5bc8-45dd-b63f-10d10fc9ec44/scratch'

# Exact 34 row order in Spriters Resource 628317.png (y = 44 + row * 17, 16x16 cells at x = 116 + col * 17, 32x16 cutin at x = 320)
SHEET_ROWS = [
    'dmgz_botamon',
    'dmgz_koromon',
    'dmgz_baby_godzilla',
    'dmgz_agumon',
    'dmgz_monodramon',
    'dmgz_little_godzilla',
    'dmgz_greymon',
    'dmgz_biollante',
    'dmgz_godzillasaurus',
    'dmgz_gigan',
    'dmgz_mothra',
    'dmgz_king_ghidorah',
    'dmgz_rodan',
    'dmgz_raremon',
    'dmgz_chibi_godzilla',
    'dmgz_chibi_mechagodzilla',
    'dmgz_godzilla_jr',
    'dmgz_metalgreymon_va',
    'dmgz_metalgreymon_g',
    'dmgz_space_godzilla',
    'dmgz_godzilla_1954',
    'dmgz_zilla',
    'dmgz_skullgreymon_g',
    'dmgz_kiryu',
    'dmgz_mecha_king_ghidorah',
    'dmgz_fire_rodan',
    'dmgz_godzilla_1994',
    'dmgz_wargreymon',
    'dmgz_wargreymon_g',
    'dmgz_destoroyah',
    'dmgz_godzilla_1999',
    'dmgz_mugendramon_mfs3',
    'dmgz_mechagodzilla',
    'dmgz_burning_godzilla',
]

# Exact 12 sprite columns in 628317.png (col 0..11)
SHEET_COLS = [
    'idle0', 'idle1', 'eat0', 'eat1', 'sleep0', 'sleep1',
    'refuse', 'happy', 'angry', 'hurt', 'lose', 'attack'
]


def extract_humulos_16(gif_path):
    im = Image.open(gif_path).convert('RGBA')
    return im.crop((2, 2, 34, 34)).resize((16, 16), Image.NEAREST)


def extract_humulos_cutin(gif_path):
    im = Image.open(gif_path).convert('RGBA')
    return im.resize((32, 16), Image.NEAREST)


def flood_clear_white(im):
    im = im.copy().convert('RGBA')
    w, h = im.size
    px = im.load()
    q = collections.deque()
    seen = set()
    for x in range(w):
        for y in (0, h - 1):
            if px[x, y][0] > 245 and px[x, y][1] > 245 and px[x, y][2] > 245:
                q.append((x, y))
                seen.add((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if (x, y) not in seen and px[x, y][0] > 245 and px[x, y][1] > 245 and px[x, y][2] > 245:
                q.append((x, y))
                seen.add((x, y))
    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and (nx, ny) not in seen:
                r, g, b, a = px[nx, ny]
                if a > 0 and r > 245 and g > 245 and b > 245:
                    seen.add((nx, ny))
                    q.append((nx, ny))
    return im


def shift_im(im, dx, dy):
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    out.paste(im, (dx, dy))
    return out


def bbox_of(im):
    px = im.load()
    nz = [(x, y) for y in range(im.height) for x in range(im.width) if px[x, y][3] >= 128]
    if not nz:
        return (0, 0, 15, 15)
    return (min(x for x, y in nz), min(y for x, y in nz), max(x for x, y in nz), max(y for x, y in nz))


def squash_down(im, rows_drop=1):
    """Squash sprite vertically while keeping bottom row grounded at row 15."""
    x0, y0, x1, y1 = bbox_of(im)
    h = y1 - y0 + 1
    out = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
    if h <= 4:
        out.paste(im, (0, 0))
        return out
    new_h = max(4, h - rows_drop)
    crop = im.crop((0, y0, 16, y1 + 1)).resize((16, new_h), Image.NEAREST)
    out.paste(crop, (0, y1 + 1 - new_h))
    return out


def synthesize_poses(idle0, idle1, energy_rgb):
    """Synthesize clean 16x16 expression frames from official idle0 & idle1."""
    x0, y0, x1, y1 = bbox_of(idle1)
    # eat0: closed mouth (idle0); eat1: open-mouth lunge (idle1 shifted 1px left if room + subtle jaw gap)
    eat0 = idle0.copy()
    eat1 = shift_im(idle1, -1 if x0 > 0 else 0, 0)
    # Open subtle mouth gap near front-left mid-upper head (facing left by default)
    px_e1 = eat1.load()
    ex0, ey0, ex1, ey1 = bbox_of(eat1)
    mouth_y = min(14, ey0 + max(2, (ey1 - ey0) // 3))
    mouth_x = min(14, ex0 + 1)
    if px_e1[mouth_x, mouth_y][3] >= 128 and px_e1[mouth_x + 1, mouth_y][3] >= 128:
        px_e1[mouth_x, mouth_y] = (200, 40, 50, 255)
        if mouth_x > 0:
            px_e1[mouth_x - 1, mouth_y] = (0, 0, 0, 0)

    # attack / angry: forward roar pose + energy spark at front mouth
    attack = eat1.copy()
    px_a = attack.load()
    spark_x = max(0, ex0 - 1) if ex0 > 0 else ex0
    px_a[spark_x, mouth_y] = (energy_rgb[0], energy_rgb[1], energy_rgb[2], 255)
    if mouth_y > 0 and px_a[spark_x, mouth_y - 1][3] == 0:
        px_a[spark_x, mouth_y - 1] = (255, 255, 255, 255)
    angry = attack.copy()

    # happy: cheerful bounce/tall stance (idle1 lifted 1px if room above, else idle1)
    happy = shift_im(idle1, 0, -1 if y0 > 0 else 0)

    # refuse: leaned back 1px right
    refuse = shift_im(idle0, 1 if x1 < 15 else 0, 0)

    # hurt / sick / lose: squashed 2px down, grounded
    hurt = squash_down(idle0, rows_drop=2)

    # sleep0 / sleep1: low grounded resting posture (squashed 2px vs 3px breathing)
    sleep0 = squash_down(idle1, rows_drop=2)
    sleep1 = squash_down(idle1, rows_drop=3)

    return {
        'idle0': idle0,
        'idle1': idle1,
        'eat0': eat0,
        'eat1': eat1,
        'attack': attack,
        'happy': happy,
        'angry': angry,
        'refuse': refuse,
        'hurt': hurt,
        'sick': hurt.copy(),
        'lose': hurt.copy(),
        'sleep0': sleep0,
        'sleep1': sleep1,
    }


def build_sprites():
    os.makedirs(OUT_SPR, exist_ok=True)
    sheet = Image.open(SHEET_628317).convert('RGBA')
    built_chars = []
    for row_idx, dmgz_id in enumerate(SHEET_ROWS):
        y0 = 44 + row_idx * 17
        frames = {}
        for col_idx, fr_name in enumerate(SHEET_COLS):
            x0 = 116 + col_idx * 17
            cell = sheet.crop((x0, y0, x0 + 16, y0 + 16))
            frames[fr_name] = cell
            cell.save(os.path.join(OUT_SPR, f'{dmgz_id}_{fr_name}.png'))
        # Official Sad cell (col 10) also serves as sick (alternates cleanly with hurt col 9)
        frames['lose'].save(os.path.join(OUT_SPR, f'{dmgz_id}_sick.png'))
        cutin = sheet.crop((320, y0, 352, y0 + 16))
        cutin.save(os.path.join(OUT_SPR, f'{dmgz_id}_cutin.png'))
        built_chars.append((dmgz_id, frames['idle0'], frames['attack'], cutin))

    # Official Godzilla Digitama directly from top-left of 628317.png (1,1..17,17)
    egg0 = sheet.crop((1, 1, 17, 17)).copy()
    epx = egg0.load()
    for ey in range(16):
        for ex in range(16):
            if epx[ex, ey] == (255, 0, 255, 255):
                epx[ex, ey] = (0, 0, 0, 0)
    egg1 = squash_down(egg0, rows_drop=1)
    egg0.save(os.path.join(OUT_SPR, 'dmgz_egg_idle0.png'))
    egg1.save(os.path.join(OUT_SPR, 'dmgz_egg_idle1.png'))

    # G-Cell Fragment (from nhoko gc-cel.gif 48x48 -> 16x16)
    frag_raw = Image.open(os.path.join(RAW, 'misc', 'gc-cel.gif')).convert('RGBA').resize((16, 16), Image.NEAREST)
    frag0 = flood_clear_white(frag_raw)
    frag1 = shift_im(frag0, 0, -1 if bbox_of(frag0)[1] > 0 else 0)
    frag0.save(os.path.join(OUT_SPR, 'dmgz_frag_idle0.png'))
    frag1.save(os.path.join(OUT_SPR, 'dmgz_frag_idle1.png'))

    # M.O.G.E.R.A. (from nhoko gc-mogera.gif 48x48 -> 16x16)
    mog_raw = Image.open(os.path.join(RAW, 'misc', 'gc-mogera.gif')).convert('RGBA').resize((16, 16), Image.NEAREST)
    mog0 = flood_clear_white(mog_raw)
    mog1 = shift_im(mog0, 0, -1 if bbox_of(mog0)[1] > 0 else 0)
    mog_hurt = squash_down(mog0, rows_drop=2)
    mog0.save(os.path.join(OUT_SPR, 'dmgz_mogera_idle0.png'))
    mog1.save(os.path.join(OUT_SPR, 'dmgz_mogera_idle1.png'))
    mog_hurt.save(os.path.join(OUT_SPR, 'dmgz_mogera_hurt.png'))

    # Anti-G Weapons (8x8): Super-X aerial craft (high) & Maser Tank (low)
    def draw_grid(rows, pal):
        h, w = len(rows), len(rows[0])
        im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        px = im.load()
        for y, r in enumerate(rows):
            for x, ch in enumerate(r):
                if ch in pal:
                    px[x, y] = pal[ch]
        return im

    superx_pal = {
        '1': (35, 42, 56, 255),
        '2': (115, 130, 150, 255),
        '3': (195, 210, 225, 255),
        '4': (255, 70, 50, 255),
        '5': (80, 220, 255, 255),
    }
    antig_high = draw_grid([
        '00111000',
        '01332100',
        '13355210',
        '12222241',
        '13222241',
        '01122110',
        '00111100',
        '00000000',
    ], superx_pal)
    maser_pal = {
        '1': (38, 46, 36, 255),
        '2': (95, 118, 86, 255),
        '3': (168, 188, 154, 255),
        '4': (90, 225, 255, 255),
        '5': (240, 245, 120, 255),
    }
    antig_low = draw_grid([
        '00001100',
        '00014510',
        '00134410',
        '01233210',
        '12332221',
        '11222221',
        '11111111',
        '01010101',
    ], maser_pal)
    antig_high.save(os.path.join(OUT_SPR, 'dmgz_antig_high.png'))
    antig_low.save(os.path.join(OUT_SPR, 'dmgz_antig_low.png'))

    # Atomic Heat Ray projectile (8x8 cyan-blue plasma blast)
    atomic_pal = {
        '1': (20, 90, 220, 255),
        '2': (60, 180, 255, 255),
        '3': (180, 245, 255, 255),
        '4': (255, 255, 255, 255),
    }
    shot_atomic = draw_grid([
        '00110000',
        '01221100',
        '12343211',
        '13444322',
        '13444322',
        '12343211',
        '01221100',
        '00110000',
    ], atomic_pal)
    shot_atomic.save(os.path.join(OUT_SPR, 'dmgz_shot_atomic.png'))

    # Extract 14 colored projectiles from nhoko weapons/*.gif (16x16 -> 8x8 transparent)
    wdir = os.path.join(RAW, 'weapons')
    for fn in sorted(os.listdir(wdir)):
        if not fn.endswith('.gif'):
            continue
        stem = fn[:-4].replace('c-', '')
        im = Image.open(os.path.join(wdir, fn)).convert('RGBA').resize((8, 8), Image.NEAREST)
        im = flood_clear_white(im)
        im.save(os.path.join(OUT_SPR, f'dmgz_shot_{stem}.png'))

    return built_chars


def build_shells():
    """Generate two 1334x926 pixel-art redrawn shells with exact screen well & button geometry.
    Uses dm1997-v1.webp solely as a read-only silhouette/well mask (never modified).
    """
    ref = Image.open(REF_SHELL).convert('RGBA')
    W, H = ref.size  # 1334 x 926
    ref_px = ref.load()

    # Work at chunky crisp pixel-art resolution (267x185, ~5x upscale) then composite exact mask
    # Actually: recolor the exact brick-pattern shell regions cleanly + draw G-Erosion styling
    # so button rings, cage bars, keyhole, and transparent screen well match LAYOUT_DMGZ to 1 px!
    # Let's inspect luminance/hue of ref to classify: body(red), crack(dark red), cage(gray), button(dark gray), well(alpha=0).
    for variant in ('black', 'classic'):
        out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        opx = out.load()
        for y in range(H):
            for x in range(W):
                r, g, b, a = ref_px[x, y]
                if a == 0:
                    opx[x, y] = (0, 0, 0, 0)
                    continue
                # Classify pixel region in reference brick shell
                is_red_body = (r - g) > 38 and (r - b) > 38
                lum = (r * 299 + g * 587 + b * 114) // 1000
                # Inside recessed inner panel around screen (x: 110..630, y: 245..735)
                in_panel = (110 <= x <= 630 and 245 <= y <= 735)

                if variant == 'black':
                    # WARGREYMON: "G" EROSION MODE COLOR (obsidian dark charcoal + magma red cracks + steel silver frame)
                    if is_red_body:
                        if lum < 92:
                            # Deep brick cracks glow dark G-cell crimson!
                            opx[x, y] = (175, 32, 34, a)
                        elif in_panel:
                            # Deep volcanic slate panel behind cage
                            opx[x, y] = (34, 34, 44, a)
                        else:
                            # Obsidian dark charcoal brick body with subtle pixel dithering
                            d = 4 if ((x // 4 + y // 4) % 2 == 0) else -3
                            base = max(24, min(62, int((lum - 80) * 0.45) + 34 + d))
                            opx[x, y] = (base, base + 1, base + 8, a)
                    else:
                        # Metallic cage, keyhole, and buttons
                        if x > 920:
                            # Right-side buttons: dark crimson-tinted gunmetal caps with bright rim
                            if lum < 45:
                                opx[x, y] = (16, 16, 22, a)
                            else:
                                v = max(48, min(145, int(lum * 0.85)))
                                opx[x, y] = (min(255, v + 32), max(20, v - 14), max(20, v - 12), a)
                        else:
                            # Cage frame & keyhole: brushed titanium gunmetal with cool cyan-blue sheen
                            if lum < 55:
                                opx[x, y] = (20, 24, 34, a)
                            else:
                                v = max(72, min(195, int(lum * 1.02)))
                                opx[x, y] = (max(0, v - 12), v, min(255, v + 18), a)
                else:
                    # WARGREYMON: "G" EROSION MODE CLASSIC COLOR (classic off-white / pearl brick + slate-blue cracks + silver cage)
                    if is_red_body:
                        if lum < 92:
                            # Crisp retro dark slate-blue cracks
                            opx[x, y] = (64, 74, 92, a)
                        elif in_panel:
                            # Light cool-gray inner panel
                            opx[x, y] = (196, 200, 208, a)
                        else:
                            # Classic warm ivory / white brick body
                            d = 3 if ((x // 4 + y // 4) % 2 == 0) else -3
                            base = max(208, min(246, int((lum - 80) * 0.35) + 224 + d))
                            opx[x, y] = (base, base - 1, base - 5, a)
                    else:
                        if x > 920:
                            # Classic dark-blue/graphite buttons
                            if lum < 45:
                                opx[x, y] = (24, 28, 36, a)
                            else:
                                v = max(56, min(140, int(lum * 0.78)))
                                opx[x, y] = (v, v + 6, min(255, v + 22), a)
                        else:
                            # Classic silver-blue metallic cage & keyhole
                            if lum < 55:
                                opx[x, y] = (46, 54, 68, a)
                            else:
                                v = max(110, min(215, int(lum * 1.12)))
                                opx[x, y] = (max(0, v - 8), v, min(255, v + 12), a)

        # Add pixel-art Godzilla 70th edition dorsal-fin energy accent bars on the outer frame
        # (well clear of the transparent screen well x:159..572, y:289..682)
        draw = ImageDraw.Draw(out)
        if variant == 'black':
            accent = (55, 195, 255, 255)
            accent2 = (235, 58, 42, 255)
            badge_bg = (22, 24, 34, 255)
            badge_fg = (245, 70, 50, 255)
        else:
            accent = (42, 148, 225, 255)
            accent2 = (210, 52, 46, 255)
            badge_bg = (52, 60, 76, 255)
            badge_fg = (240, 244, 250, 255)

        # Subtle glowing G-cell pips along left/top metal cage rail (pixel-art blocks of 6px)
        for i in range(6):
            bx = 44 + i * 18
            draw.rectangle([bx, 200, bx + 10, 212], fill=accent if i % 2 == 0 else accent2)
            draw.rectangle([bx, 758, bx + 10, 770], fill=accent2 if i % 2 == 0 else accent)

        # Compact "G70" pixel badge on bottom-right below C button (around x=870..960, y=820..865)
        draw.rectangle([852, 816, 972, 868], fill=badge_bg, outline=accent, width=4)
        # Pixel glyphs 'G', '7', '0' at 6px dot size
        glyphs = {
            'G': ['01110', '10000', '10111', '10001', '01110'],
            '7': ['11111', '00010', '00100', '01000', '01000'],
            '0': ['01110', '10011', '10101', '11001', '01110'],
        }
        gx = 868
        for ch in 'G70':
            for ry, row in enumerate(glyphs[ch]):
                for rx, bit in enumerate(row):
                    if bit == '1':
                        draw.rectangle([gx + rx * 5, 828 + ry * 5, gx + rx * 5 + 4, 828 + ry * 5 + 4], fill=badge_fg)
            gx += 32

        out.save(os.path.join(OUT_SHELL, f'dmc-gz-{variant}.webp'), 'WEBP', quality=92, method=6)


def paint_bg_scene(tier, tod):
    """Paint a crisp 96x96 pixel-art COLOR background for G-Cell tier 1..4 and time-of-day.
    Band y=0..23 sits behind top 4 icons, y=24..71 maps onto the 32x16 LCD dots, y=72..95 behind bottom icons.
    Keep the middle band readable and high-contrast so 16x16 color sprites pop cleanly!
    """
    im = Image.new('RGBA', (96, 96), (0, 0, 0, 255))
    px = im.load()

    # Sky palettes per (tier, tod)
    skies = {
        (1, 'day'):   [(102, 168, 224), (156, 206, 236), (208, 228, 232)],
        (1, 'dusk'):  [(96, 72, 136),   (204, 118, 92),  (242, 184, 112)],
        (1, 'night'): [(20, 26, 58),    (34, 48, 92),    (54, 72, 118)],
        (2, 'day'):   [(72, 152, 226),  (132, 198, 240), (192, 230, 246)],
        (2, 'dusk'):  [(84, 58, 122),   (216, 112, 76),  (248, 196, 108)],
        (2, 'night'): [(16, 24, 56),    (28, 44, 88),    (46, 68, 116)],
        (3, 'day'):   [(88, 156, 212),  (148, 194, 226), (196, 218, 232)],
        (3, 'dusk'):  [(92, 46, 92),    (212, 92, 72),   (246, 156, 86)],
        (3, 'night'): [(18, 20, 48),    (36, 36, 78),    (58, 52, 96)],
        (4, 'day'):   [(116, 76, 84),   (174, 108, 94),  (212, 148, 116)],
        (4, 'dusk'):  [(92, 34, 44),    (194, 68, 48),   (238, 124, 66)],
        (4, 'night'): [(26, 14, 28),    (58, 24, 38),    (104, 38, 42)],
    }
    c0, c1, c2 = skies[(tier, tod)]
    horizon = 44 if tier != 2 else 40

    def lerp_col(a, b, t):
        return (int(a[0] + (b[0] - a[0]) * t), int(a[1] + (b[1] - a[1]) * t), int(a[2] + (b[2] - a[2]) * t))

    # Draw stepped pixel-art sky gradient
    for y in range(horizon):
        t = (y // 3) * 3 / max(1, horizon - 1)
        col = lerp_col(c0, c1, t * 2) if t < 0.5 else lerp_col(c1, c2, (t - 0.5) * 2)
        for x in range(96):
            px[x, y] = (*col, 255)

    # Night stars or daytime clouds
    if tod == 'night':
        for sx, sy in [(8, 6), (22, 12), (37, 5), (54, 14), (71, 8), (85, 16), (15, 22), (63, 24), (80, 27)]:
            if sy < horizon - 4:
                px[sx, sy] = (230, 238, 255, 255)
    else:
        cloud_col = (242, 246, 250) if tod == 'day' else (248, 206, 164)
        for cx, cy, cw in [(10, 12, 22), (56, 8, 26), (32, 20, 18), (74, 18, 16)]:
            for dx in range(cw):
                for dy in range(4):
                    if dy == 0 and (dx < 3 or dx > cw - 4):
                        continue
                    if 0 <= cx + dx < 96 and 0 <= cy + dy < horizon - 6:
                        px[cx + dx, cy + dy] = (*cloud_col, 255)

    if tier == 1:
        # Lv1: Wilderness (荒野) — rugged volcanic peaks & dry rocky desert floor
        mtn_far = (98, 96, 114) if tod == 'day' else ((96, 62, 82) if tod == 'dusk' else (36, 42, 68))
        mtn_near = (128, 98, 76) if tod == 'day' else ((118, 68, 56) if tod == 'dusk' else (48, 44, 58))
        g_top = (182, 148, 102) if tod == 'day' else ((154, 104, 72) if tod == 'dusk' else (68, 62, 66))
        g_bot = (138, 106, 70) if tod == 'day' else ((110, 68, 48) if tod == 'dusk' else (48, 42, 50))
        for x in range(96):
            # Far jagged peaks
            h1 = int(10 * math.sin(x * 0.09) + 6 * math.cos(x * 0.21) + 12)
            for y in range(max(0, horizon - h1), horizon):
                px[x, y] = (*mtn_far, 255)
            # Near crags
            h2 = int(6 * math.sin(x * 0.14 + 1.4) + 5)
            for y in range(max(0, horizon - h2), horizon):
                px[x, y] = (*mtn_near, 255)
        for y in range(horizon, 96):
            t = (y - horizon) / max(1, 95 - horizon)
            col = lerp_col(g_top, g_bot, (int(t * 6) / 6))
            for x in range(96):
                d = 6 if ((x + y) % 7 == 0 and y > 56) else 0
                px[x, y] = (max(0, col[0] - d), max(0, col[1] - d), max(0, col[2] - d), 255)
        # Scattered boulders
        rock = (104, 82, 62) if tod != 'night' else (36, 36, 48)
        for rx, ry, rw in [(12, 66, 8), (74, 62, 10), (42, 78, 12), (20, 84, 7)]:
            for dy in range(4):
                for dx in range(rw - dy):
                    if 0 <= rx + dx < 96 and 0 <= ry + dy < 96:
                        px[rx + dx, ry + dy] = (*rock, 255)

    elif tier == 2:
        # Lv2: Ocean (海洋) — distant island & Pacific waves
        isl = (76, 108, 92) if tod == 'day' else ((96, 62, 68) if tod == 'dusk' else (28, 38, 56))
        for x in range(14, 42):
            ih = int(7 * math.sin((x - 14) / 28.0 * math.pi))
            for y in range(horizon - ih, horizon):
                px[x, y] = (*isl, 255)
        sea_top = (54, 134, 206) if tod == 'day' else ((128, 78, 96) if tod == 'dusk' else (24, 52, 98))
        sea_bot = (30, 84, 152) if tod == 'day' else ((56, 44, 78) if tod == 'dusk' else (14, 30, 66))
        foam = (196, 234, 250) if tod == 'day' else ((246, 178, 118) if tod == 'dusk' else (96, 134, 186))
        for y in range(horizon, 96):
            t = (y - horizon) / max(1, 95 - horizon)
            col = lerp_col(sea_top, sea_bot, int(t * 5) / 5)
            for x in range(96):
                px[x, y] = (*col, 255)
        # Pixel wave glints
        for wy in range(horizon + 4, 92, 6):
            off = (wy * 7) % 19
            for wx in range(off, 94, 18):
                for dx in range(5):
                    if wx + dx < 96:
                        px[wx + dx, wy] = (*foam, 255)

    elif tier == 3:
        # Lv3: City Seaside (臨海都市) — Tokyo Bay waterfront skyline + bridge + harbor water
        bldg = (72, 86, 108) if tod == 'day' else ((76, 48, 66) if tod == 'dusk' else (26, 30, 52))
        win_c = (210, 232, 245) if tod == 'day' else ((255, 208, 112) if tod == 'dusk' else (255, 224, 110))
        skyline = [(0, 12, 16), (12, 10, 22), (24, 12, 14), (38, 14, 24), (56, 10, 18), (70, 12, 20), (84, 12, 15)]
        for bx, bw, bh in skyline:
            for y in range(horizon - bh, horizon):
                for x in range(bx, min(96, bx + bw)):
                    px[x, y] = (*bldg, 255)
                    if (x - bx) % 3 == 1 and (y - (horizon - bh)) % 4 == 2 and x < bx + bw - 1:
                        px[x, y] = (*win_c, 255)
        # Harbor seawall + water
        wall = (124, 130, 138) if tod != 'night' else (56, 60, 74)
        for y in range(horizon, horizon + 6):
            for x in range(96):
                px[x, y] = (*wall, 255)
        bay_top = (64, 126, 174) if tod == 'day' else ((122, 68, 80) if tod == 'dusk' else (24, 42, 74))
        bay_bot = (42, 86, 130) if tod == 'day' else ((68, 42, 62) if tod == 'dusk' else (16, 26, 52))
        for y in range(horizon + 6, 96):
            t = (y - horizon - 6) / max(1, 89 - horizon)
            col = lerp_col(bay_top, bay_bot, int(t * 4) / 4)
            for x in range(96):
                px[x, y] = (*col, 255)
        # Reflections
        refl = (255, 208, 100) if tod != 'day' else (168, 214, 236)
        for ry in range(horizon + 9, 92, 5):
            for rx in (16, 44, 74):
                for dx in range(4):
                    px[rx + dx, ry] = (*refl, 255)

    else:
        # Lv4: Inside City (都市內部) — towering burning metro skyline + red alert glow + cracked street
        b_far = (86, 52, 64) if tod == 'day' else ((72, 34, 44) if tod == 'dusk' else (36, 20, 34))
        b_near = (58, 44, 56) if tod == 'day' else ((52, 28, 38) if tod == 'dusk' else (24, 18, 30))
        win_on = (255, 190, 90) if tod != 'day' else (242, 216, 168)
        beacon = (255, 62, 48)
        # Far skyscrapers
        for bx, bw, bh in [(4, 14, 30), (22, 16, 34), (44, 12, 28), (62, 16, 32), (82, 12, 26)]:
            for y in range(max(0, horizon + 10 - bh), horizon + 10):
                for x in range(bx, min(96, bx + bw)):
                    px[x, y] = (*b_far, 255)
        # Near skyscrapers + red rooftop beacons
        for bx, bw, bh in [(0, 14, 24), (18, 12, 28), (68, 14, 26), (84, 12, 22)]:
            top_y = horizon + 14 - bh
            for y in range(max(0, top_y), horizon + 14):
                for x in range(bx, min(96, bx + bw)):
                    px[x, y] = (*b_near, 255)
                    if (x - bx) % 3 == 1 and (y - top_y) % 4 == 2 and x < bx + bw - 1:
                        px[x, y] = (*win_on, 255)
            px[bx + bw // 2, max(0, top_y - 1)] = (*beacon, 255)
            px[bx + bw // 2, max(0, top_y - 2)] = (*beacon, 255)
        # Asphalt city avenue floor (y=58..95) with crosswalk dashes
        road_t = (110, 92, 96) if tod == 'day' else ((88, 62, 66) if tod == 'dusk' else (48, 38, 46))
        road_b = (74, 62, 68) if tod == 'day' else ((56, 38, 44) if tod == 'dusk' else (30, 24, 32))
        for y in range(horizon + 14, 96):
            t = (y - horizon - 14) / max(1, 95 - horizon - 14)
            col = lerp_col(road_t, road_b, int(t * 4) / 4)
            for x in range(96):
                px[x, y] = (*col, 255)
        for dx in range(6, 90, 14):
            for y in range(74, 78):
                for x in range(dx, min(96, dx + 8)):
                    px[x, y] = (224, 198, 152, 255) if tod != 'night' else (158, 126, 96, 255)

    return im


def paint_unlock_bgs():
    """Paint Quest Area 1 (Device Logo) and Area F (70th Anniversary Logo) 96x96 backgrounds."""
    for name, c_top, c_bot, accent in [
        ('dmgz_bg_logo', (26, 36, 62), (16, 20, 38), (80, 205, 255)),
        ('dmgz_bg_70th', (58, 18, 22), (24, 12, 16), (255, 196, 64)),
    ]:
        im = Image.new('RGBA', (96, 96), (*c_top, 255))
        px = im.load()
        for y in range(96):
            t = (y // 4) * 4 / 95.0
            col = tuple(int(c_top[i] + (c_bot[i] - c_top[i]) * t) for i in range(3))
            for x in range(96):
                grid = 8 if (x % 8 == 0 or y % 8 == 0) else 0
                px[x, y] = (min(255, col[0] + grid), min(255, col[1] + grid), min(255, col[2] + grid), 255)
        d = ImageDraw.Draw(im)
        d.rectangle([4, 24, 91, 71], outline=(*accent, 255), width=1)
        im.save(os.path.join(OUT_BG, f'{name}.png'))


def build_backgrounds():
    os.makedirs(OUT_BG, exist_ok=True)
    for tier in (1, 2, 3, 4):
        for tod in ('day', 'dusk', 'night'):
            im = paint_bg_scene(tier, tod)
            im.save(os.path.join(OUT_BG, f'dmgz_bg_lv{tier}_{tod}.png'))
    paint_unlock_bgs()


def build_preview(built_chars):
    """Render a compact contact sheet to scratch for visual QC."""
    cols = 6
    rows = math.ceil(len(built_chars) / cols)
    cell_w, cell_h = 120, 56
    sheet = Image.new('RGBA', (cols * cell_w, rows * cell_h), (24, 28, 36, 255))
    for i, (cid, i0, i1, ci) in enumerate(built_chars):
        cx = (i % cols) * cell_w + 4
        cy = (i // cols) * cell_h + 8
        sheet.paste(i0.resize((32, 32), Image.NEAREST), (cx, cy), i0.resize((32, 32), Image.NEAREST))
        sheet.paste(i1.resize((32, 32), Image.NEAREST), (cx + 34, cy), i1.resize((32, 32), Image.NEAREST))
        sheet.paste(ci.resize((48, 24), Image.NEAREST), (cx + 68, cy + 4), ci.resize((48, 24), Image.NEAREST))
    sheet.save(os.path.join(PREVIEW_DIR, 'dmgz_sprites_preview.png'))

    bg_strip = Image.new('RGBA', (96 * 4, 96 * 3), (0, 0, 0, 255))
    for ti, tier in enumerate((1, 2, 3, 4)):
        for di, tod in enumerate(('day', 'dusk', 'night')):
            bg = Image.open(os.path.join(OUT_BG, f'dmgz_bg_lv{tier}_{tod}.png'))
            bg_strip.paste(bg, (ti * 96, di * 96))
    bg_strip.save(os.path.join(PREVIEW_DIR, 'dmgz_bgs_preview.png'))


def main():
    built = build_sprites()
    build_shells()
    build_backgrounds()
    build_preview(built)
    spr_cnt = len([f for f in os.listdir(OUT_SPR) if f.endswith('.png')])
    bg_cnt = len([f for f in os.listdir(OUT_BG) if f.startswith('dmgz_') and f.endswith('.png')])
    print(f'Built {len(built)} characters ({spr_cnt} PNGs), {bg_cnt} backgrounds, 2 shells.')


if __name__ == '__main__':
    main()
