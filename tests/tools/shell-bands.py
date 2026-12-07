# v184 test helper: LCD-hole transparency and icon-band smoothness of a brick shell.
# v185: also reports how much of each band is still opaque (the panel is open now).
# v189: "opaque" = alpha > 24 (the hole carries a faint sheen and a top contact shadow); the
# glass is sharp-cornered with a bezel + recessed well around it (recess.py).
# v187: the opening is the COLOR glass, a square at shell px 159-573 x 264-688
# (1334x926, r 15): dot area = its middle half, icon bands = top / bottom
# quarter. ringOpaque = how much of the rest of the old v185 opening
# (148-622 x 252-701) is closed again (1 = all).
import sys, json
from PIL import Image
import numpy as np
GX0, GY0, GX1, GY1 = 154, 264, 578, 688
out = {}
for f in sys.argv[2:]:
    a = np.asarray(Image.open(f).convert('RGBA')).astype(float); H, W = a.shape[:2]
    sx, sy = W / 1334.0, H / 926.0
    gx0, gy0, gx1, gy1 = int(GX0 * sx), int(GY0 * sy), int(GX1 * sx), int(GY1 * sy)
    g = gy1 - gy0
    y0, y1 = gy0 + g // 4, gy0 + 3 * g // 4
    holeA = a[y0 + 6:y1 - 6, gx0 + 6:gx1 - 6, 3]
    res = {'holeOpaque': float((holeA > 24).mean())}
    lum = a[:, :, 0] * .299 + a[:, :, 1] * .587 + a[:, :, 2] * .114
    for name, ys in (('top', (gy0 + 18, y0 - 4)), ('bot', (y1 + 4, gy1 - 18))):
        reg = a[ys[0]:ys[1], gx0 + 18:gx1 - 18]; l = lum[ys[0]:ys[1], gx0 + 18:gx1 - 18]
        res[name + 'Opaque'] = float((reg[:, :, 3] > 24).mean())
        bg = (l > 90) & (reg[:, :, 3] > 24)
        cols = reg[:, :, :3][bg]
        if len(cols) == 0:
            res[name + 'P95'] = 0.0
            continue
        med = np.median(cols, 0)
        res[name + 'P95'] = float(np.percentile(np.abs(cols - med).max(1), 95))
    ring = np.zeros((H, W), bool)
    ring[int(252 * sy):int(701 * sy), int(148 * sx):int(622 * sx)] = True
    ring[gy0 - 2:gy1 + 2, gx0 - 2:gx1 + 2] = False
    res['ringOpaque'] = float((a[:, :, 3][ring] >= 250).mean())
    out[f.split('/')[-1]] = res
print(json.dumps(out))
