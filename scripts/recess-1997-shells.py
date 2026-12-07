# v189 (realistic COLOR recess): rebuild icons/shell/dm1997-vN.webp from the
# v187/v188 shells (SRC) so that
#   * the LCD hole is a SHARP square (shell px 159-573 x 269-683, no corner radius)
#   * a very thin sharp dark bezel (BEZ px) rings the LCD
#   * the gutter around it is a rounded "well" cut into the panel: darkest under
#     the top lip, mid-dark on the sides, lighter at the bottom, dark corner
#     pockets, a lip highlight on the lower/right outer edge
#   * inside the hole: a short soft contact shadow along the TOP edge only and a
#     very faint diagonal sheen (alpha only; the picture stays untouched)
# Only pixels that equal the flat panel colour (the clips, frame and everything
# else keep their pixels) are shaded. Usage: recess.py SRC DST
import sys, numpy as np
from PIL import Image
SRC, DST = sys.argv[1], sys.argv[2]
# the hole = the dot window of LAYOUT_1997C (glass less its 5 px rim): the dots can never be larger than
# the hole, so the picture never gets covered; what the integer fit leaves is the canvas's flat bezel navy
X0, Y0, X1, Y1 = 159, 269, 573, 683
BEZ = 3                                  # bezel line outside the hole (shell px)
ML, MR, MT, MB, RW = 13, 17, 22, 14, 14
TINT = np.array([14., 12., 26.])
BEZC = np.array([11., 11., 24.])
SS = 4
for v in range(1, 6):
    a = np.asarray(Image.open(f'{SRC}/dm1997-v{v}.webp').convert('RGBA')).astype(float)
    H, W = a.shape[:2]
    cas = a[480, 138, :3].copy()
    # the v187 shell is open over the old (rounded) glass 154-578 x 264-688: close it with the panel
    # colour first (clips keep their pixels), then cut the new, smaller hole below
    OX0, OY0, OX1, OY1 = 154, 264, 578, 688
    sub = a[OY0:OY1, OX0:OX1]
    al0 = sub[:, :, 3:4] / 255
    sub[:, :, :3] = al0 * sub[:, :, :3] + (1 - al0) * cas
    sub[:, :, 3] = 255
    yy, xx = np.mgrid[0:H, 0:W]; xc = xx + 0.5; yc = yy + 0.5
    diff = np.abs(a[:, :, :3] - cas).max(2)
    w = np.clip(1 - (diff - 4) / 40.0, 0, 1) * (a[:, :, 3] / 255)       # "this pixel is panel"
    # v187's rounded hole corners are panel-coloured but transparent: treat the glass rect as panel
    glass = (xx >= X0) & (xx < X1) & (yy >= Y0) & (yy < Y1)
    # --- well (rounded rect around the glass), supersampled coverage
    wx0, wy0, wx1, wy1 = X0 - ML, Y0 - MT, X1 + MR, Y1 + MB
    ys = (np.mgrid[0:H * SS, 0:W * SS][0] + 0.5) / SS; xs = (np.mgrid[0:H * SS, 0:W * SS][1] + 0.5) / SS
    cx = np.clip(xs, wx0 + RW, wx1 - RW); cy = np.clip(ys, wy0 + RW, wy1 - RW)
    cw = (((xs - cx) ** 2 + (ys - cy) ** 2 <= RW * RW) & (xs >= wx0) & (xs <= wx1) & (ys >= wy0) & (ys <= wy1)).reshape(H, SS, W, SS).mean((1, 3))
    # signed distance (inside positive) to the well edge, pixel centres
    qx = np.abs(xc - (wx0 + wx1) / 2) - ((wx1 - wx0) / 2 - RW); qy = np.abs(yc - (wy0 + wy1) / 2) - ((wy1 - wy0) / 2 - RW)
    sd = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2) + np.minimum(np.maximum(qx, qy), 0) - RW   # <0 inside
    din = -sd
    # outward normal (towards the well edge) from the gradient of sd
    gy, gx = np.gradient(sd)
    gl = np.maximum(np.hypot(gx, gy), 1e-6); nx, ny = gx / gl, gy / gl
    # --- shade amount A in the well
    dxl = np.maximum(X0 - xc, 0); dxr = np.maximum(xc - X1, 0); dyt = np.maximum(Y0 - yc, 0); dyb = np.maximum(yc - Y1, 0)
    # nearest glass side decides the base wall strength
    side = np.stack([dyt, dxl, dxr, dyb]); which = side.argmax(0)
    base = np.choose(which, [0.44, 0.34, 0.38, 0.28])
    lip = 0.20 * np.exp(-np.maximum(yc - wy0, 0) / 42.0)                 # shadow thrown by the top lip
    cdist = np.minimum(np.hypot(np.minimum(np.abs(xc - wx0), np.abs(xc - wx1)), np.minimum(np.abs(yc - wy0), np.abs(yc - wy1))), 60)
    ao = 0.20 * np.exp(-cdist / 15.0)                                    # corner pockets
    A = np.clip(base + lip + ao, 0, 0.82)
    # --- bezel (sharp, outside the glass)
    bez = (xx >= X0 - BEZ) & (xx < X1 + BEZ) & (yy >= Y0 - BEZ) & (yy < Y1 + BEZ) & ~glass
    out = a.copy()
    inwell = (cw > 0) & ~glass & ~bez
    k = (A * cw * w)[inwell][:, None]
    out[inwell, :3] = out[inwell, :3] * (1 - k) + TINT * k
    # lip edge: dark on the top/left outer edge, light on the bottom/right (faces the light)
    band = np.exp(-np.maximum(din, 0) / 1.3) * (cw > 0) * w
    dark = np.clip(-(nx * 0.6 + ny * 0.8), 0, 1) * 0.30 * band         # edge faces up/left
    lite = np.clip((nx * 0.6 + ny * 0.8), 0, 1) * 0.20 * band          # edge faces down/right
    m = (cw > 0) & ~glass & ~bez
    out[m, :3] = out[m, :3] * (1 - dark[m, None]) + 0 * dark[m, None]
    out[m, :3] = out[m, :3] * (1 - lite[m, None]) + 255 * lite[m, None]
    bm = bez & (w > 0)
    kb = (0.94 * w)[bm][:, None]
    out[bm, :3] = out[bm, :3] * (1 - kb) + BEZC * kb
    # --- the LCD hole: transparent + contact shadow (top only) + faint sheen
    gw, gh = X1 - X0, Y1 - Y0
    u = (xc - X0) / gw; vv = (yc - Y0) / gh
    hs = 22.0
    shadow = 0.38 * np.clip(1 - (yc - Y0) / hs, 0, 1) ** 2
    sheen = np.interp((u + vv) / 2, [0, 0.28, 0.5, 1], [0.035, 0.010, 0.0, 0.0])
    al = 1 - (1 - shadow) * (1 - sheen)
    rgb = np.where(al[..., None] > 0, (255 * (sheen * (1 - shadow)))[..., None] / np.maximum(al[..., None], 1e-6), 0)
    out[glass, :3] = rgb[glass]
    out[glass, 3] = (al * 255)[glass]
    Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8), 'RGBA').save(f'{DST}/dm1997-v{v}.webp', 'WEBP', quality=100, alpha_quality=100, exact=True, method=6)
    o = np.asarray(Image.open(f'{DST}/dm1997-v{v}.webp').convert('RGBA'))
    holes = np.where(o[200:760, 100:700, 3] < 20)
    print(v, 'cas', cas.astype(int), 'hole(alpha<20)', holes[1].min() + 100, holes[1].max() + 100, holes[0].min() + 200, holes[0].max() + 200)
