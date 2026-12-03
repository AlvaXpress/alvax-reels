# One-off: cut the cream background off the 8 hoodie mockups -> designs/cut/<colour>.png (RGBA, 700px)
import sys, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi
src, out = sys.argv[1], sys.argv[2]
for c in ['black','red','navy-blue','melange-grey','maroon','olive-green','petrol-blue','lavender']:
    im = Image.open(f'{src}/hoodie-{c}.jpg').convert('RGB'); a = np.asarray(im).astype(int)
    bg = np.median(np.concatenate([a[:6].reshape(-1,3), a[-6:].reshape(-1,3), a[:,:6].reshape(-1,3), a[:,-6:].reshape(-1,3)]), axis=0)
    near = np.abs(a - bg).sum(axis=2) < 38
    lab, n = ndi.label(near); edge = set(lab[0]) | set(lab[-1]) | set(lab[:,0]) | set(lab[:,-1]); edge.discard(0)
    bgm = np.isin(lab, list(edge))
    fg = ~bgm; fg = ndi.binary_opening(fg, iterations=1); fg = ndi.binary_fill_holes(fg)
    lab2, n2 = ndi.label(fg); sizes = ndi.sum(fg, lab2, range(1, n2+1)); fg = lab2 == (1+int(np.argmax(sizes)))
    alpha = Image.fromarray((fg*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.1))
    rgba = im.copy(); rgba.putalpha(alpha); rgba = rgba.crop(rgba.getbbox()); rgba.save(f'{out}/{c}.png'); print(c, rgba.size)
