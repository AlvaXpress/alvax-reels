"""Cuts the hoodie out of its white background, makes colour versions, and places each on a 1080x1920 scene."""
import sys, numpy as np, cv2
from scipy import ndimage as ndi
src = sys.argv[1] if len(sys.argv) > 1 else 'designs/source-red-hoodie.png'
im = cv2.imread(src); h, w = im.shape[:2]
near_white = (im.min(axis=2) > 238)
lab, n = ndi.label(near_white)
border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
bg = np.isin(lab, list(border))
mask = (~bg).astype(np.uint8) * 255
mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
mask = cv2.GaussianBlur(mask, (5, 5), 0)
hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV).astype(np.float32)
logo = (hsv[..., 1] < 70) & (hsv[..., 2] > 170) & (mask > 200)   # white print stays white
def variant(kind):
    v = hsv.copy()
    if kind == 'black': v[..., 1] *= 0.05; v[..., 2] *= 0.26
    if kind == 'navy': v[..., 0] = 110; v[..., 1] = np.clip(v[..., 1] * 0.95, 0, 255); v[..., 2] *= 0.5
    out = cv2.cvtColor(np.clip(v, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR)
    out[logo] = im[logo]
    return out
def scene(body, name):
    W, H = 1080, 1920
    yy, xx = np.mgrid[0:H, 0:W]; d = np.sqrt(((xx - W / 2) / W) ** 2 + ((yy - H * 0.47) / H) ** 2)
    c1 = np.array([197, 211, 217], np.float32); c2 = np.array([162, 181, 189], np.float32)  # BGR of #d9d3c5 / #bdb5a2
    canvas = (c1 + (c2 - c1) * np.clip(d * 1.8, 0, 1)[..., None]).astype(np.float32)
    sc = 960 / w; hh, ww = int(h * sc), 960
    b = cv2.resize(body, (ww, hh), interpolation=cv2.INTER_LANCZOS4); m = cv2.resize(mask, (ww, hh)).astype(np.float32) / 255
    x0, y0 = (W - ww) // 2, 560
    sh = np.zeros((H, W), np.float32); sh[y0 + hh - 40:y0 + hh + 20, x0 + 120:x0 + ww - 120] = 0.5
    sh = cv2.GaussianBlur(sh, (151, 61), 0); canvas *= (1 - 0.35 * sh[..., None])
    roi = canvas[y0:y0 + hh, x0:x0 + ww]; canvas[y0:y0 + hh, x0:x0 + ww] = roi * (1 - m[..., None]) + b.astype(np.float32) * m[..., None]
    cv2.imwrite(f'designs/scene-{name}.png', np.clip(canvas, 0, 255).astype(np.uint8))
scene(im, 'red'); scene(variant('black'), 'black'); scene(variant('navy'), 'navy'); print('scenes ok', n)
