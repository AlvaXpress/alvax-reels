# One-off: cut the plain background off mockups -> designs/cut/<name>.png (RGBA). Usage: prep_cutouts.py <srcdir> <outdir>
import sys, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi
src, out = sys.argv[1], sys.argv[2]
import glob, os
files = sorted(glob.glob(f'{src}/*.jpg'))
for fpath in files:
    c = os.path.basename(fpath)[:-4].replace('hoodie-', '')
    c = c if c.startswith(('ostee','crew','jogger')) else c
    im = Image.open(fpath).convert('RGB'); a = np.asarray(im).astype(int)
    bg = np.median(np.concatenate([a[:6].reshape(-1,3), a[-6:].reshape(-1,3), a[:,:6].reshape(-1,3), a[:,-6:].reshape(-1,3)]), axis=0)
    near = np.abs(a - bg).sum(axis=2) < 38
    if c.startswith('jogger'): near = a.mean(axis=2) > 92   # dark trousers on a light backdrop with grey shadow
    lab, n = ndi.label(near); edge = set(lab[0]) | set(lab[-1]) | set(lab[:,0]) | set(lab[:,-1]); edge.discard(0)
    bgm = np.isin(lab, list(edge))
    fg = ~bgm; fg = ndi.binary_opening(fg, iterations=1); fg = ndi.binary_fill_holes(fg)
    lab2, n2 = ndi.label(fg); sizes = ndi.sum(fg, lab2, range(1, n2+1)); fg = lab2 == (1+int(np.argmax(sizes)))
    alpha = Image.fromarray((fg*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.1))
    rgba = im.copy(); rgba.putalpha(alpha); rgba = rgba.crop(rgba.getbbox()); rgba.thumbnail((900, 1000), Image.LANCZOS); rgba.save(f'{out}/{c}.png'); print(c, rgba.size)
