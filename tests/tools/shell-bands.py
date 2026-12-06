# v184 test helper: LCD-hole transparency and icon-band smoothness of a brick shell.
# v185: also reports how much of each band is still opaque (the panel is open now).
import sys, json
from PIL import Image
import numpy as np
lay = json.load(open(sys.argv[1] + '/layout.json'))
out = {}
for f in sys.argv[2:]:
    a = np.asarray(Image.open(f).convert('RGBA')).astype(float); H, W = a.shape[:2]
    L = lay['lcd']; x0 = int(W * L['left'] / 100); y0 = int(H * L['top'] / 100); x1 = int(W * (L['left'] + L['width']) / 100); y1 = int(H * (L['top'] + L['height']) / 100)
    holeA = a[y0 + 6:y1 - 6, x0 + 6:x1 - 6, 3]
    res = {'holeOpaque': float((holeA > 0).mean())}
    lum = a[:, :, 0] * .299 + a[:, :, 1] * .587 + a[:, :, 2] * .114
    for name, ys in (('top', (y0 - int(H * .085), y0 - 4)), ('bot', (y1 + 4, y1 + int(H * .085)))):
        reg = a[ys[0]:ys[1], x0 + 4:x1 - 4]; l = lum[ys[0]:ys[1], x0 + 4:x1 - 4]
        res[name + 'Opaque'] = float((reg[:, :, 3] > 0).mean())
        bg = (l > 90) & (reg[:, :, 3] > 0)  # not icon ink; v185: open (transparent) band = nothing printed
        cols = reg[:, :, :3][bg]
        if len(cols) == 0:
            res[name + 'P95'] = 0.0
            continue
        med = np.median(cols, 0)
        res[name + 'P95'] = float(np.percentile(np.abs(cols - med).max(1), 95))
    out[f.split('/')[-1]] = res
print(json.dumps(out))
