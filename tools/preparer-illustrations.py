"""Prépare les illustrations générées pour le site.
- recale : le fond devient exactement la couleur de la section (le décalage est appliqué
  en proportion du « fond » dans chaque pixel, donc pas de liseré autour du sujet) ;
- detoure : le fond bleu uni devient transparent (seulement la zone de fond reliée aux bords,
  pour garder les éléments bleus à l'intérieur du décor).
Usage : python3 preparer-illustrations.py recale  src.png dst.jpg "#F6F3EC" largeur
        python3 preparer-illustrations.py detoure src.png dst.png largeur [amincir_px]"""
import subprocess, sys
import numpy as np

def load(p):
    w, h = map(int, subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', p],
                                   capture_output=True, text=True).stdout.strip().split(','))
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(h, w, 3).astype(np.float32)

def save(a, dst, width, alpha=None):
    h, w = a.shape[:2]
    if alpha is None:
        buf, fmt = np.clip(a + .5, 0, 255).astype(np.uint8).tobytes(), 'rgb24'
    else:
        buf = np.dstack([np.clip(a + .5, 0, 255), np.clip(alpha * 255 + .5, 0, 255)]).astype(np.uint8).tobytes(); fmt = 'rgba'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', fmt, '-s', f'{w}x{h}', '-i', '-',
                    '-vf', f'scale={width}:-2:flags=lanczos',
                    *(['-c:v', 'mjpeg', '-q:v', '2', '-pix_fmt', 'yuvj444p'] if alpha is None else ['-c:v', 'png', '-pred', 'mixed']),
                    dst], input=buf, check=True)

def border_bg(a):
    c = np.concatenate([a[:30, :30].reshape(-1, 3), a[:30, -30:].reshape(-1, 3), a[-30:, :30].reshape(-1, 3), a[-30:, -30:].reshape(-1, 3)])
    return np.median(c, axis=0)

mode = sys.argv[1]
a = load(sys.argv[2])
if mode == 'recale':
    target = np.array([int(sys.argv[4][i:i + 2], 16) for i in (1, 3, 5)], np.float32)
    bg = border_bg(a)
    d = np.sqrt(((a - bg) ** 2).sum(-1))
    bgness = np.clip(1 - d / 70, 0, 1)[..., None]
    out = a + (target - bg) * bgness
    out[d < 10] = target                                   # le fond lui-même : couleur exacte, sans bruit
    save(out, sys.argv[3], int(sys.argv[5]))
    print('fond', bg.round(), '->', target)
else:
    bg = border_bg(a)
    bbn = bg[2] - max(bg[0], bg[1])
    bn = a[..., 2] - np.maximum(a[..., 0], a[..., 1])
    t0, t1 = bbn * .25, bbn * .8
    alpha = np.clip((t1 - bn) / (t1 - t0), 0, 1)
    # seul le fond relié aux bords est retiré (calcul à basse définition, puis agrandi)
    k = 4
    small = (bn[::k, ::k] > t0)
    reach = np.zeros_like(small); reach[0, :] = small[0, :]; reach[-1, :] = small[-1, :]; reach[:, 0] = small[:, 0]; reach[:, -1] = small[:, -1]
    while True:
        p = np.pad(reach, 1)
        grow = (p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:] | reach) & small
        if (grow == reach).all(): break
        reach = grow
    p = np.pad(reach, 2)
    near = np.zeros_like(reach)
    for dy in range(5):
        for dx in range(5): near |= p[dy:dy + reach.shape[0], dx:dx + reach.shape[1]]
    zone = np.repeat(np.repeat(near, k, 0), k, 1)[:a.shape[0], :a.shape[1]]
    alpha = np.where(zone, alpha, 1)
    # bords : on retire la part de fond, et pas de reflet bleu
    m = (alpha > 0) & (alpha < 1)
    for c in range(3):
        ch = a[..., c]
        ch[m] = np.clip((ch[m] - (1 - alpha[m]) * bg[c]) / alpha[m], 0, 255)
    a[..., 2] = np.where(zone, np.minimum(a[..., 2], np.maximum(a[..., 0], a[..., 1]) + 6), a[..., 2])
    # option : amincir le bord de quelques pixels (efface un liseré sombre du contour)
    choke = int(sys.argv[5]) if len(sys.argv) > 5 else 0
    for _ in range(choke):
        p = np.pad(alpha, 1, mode='edge')
        alpha = np.minimum.reduce([p[1:-1, 1:-1], p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
    if choke:
        p = np.pad(alpha, 1, mode='edge')
        alpha = (p[1:-1, 1:-1] * 4 + p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 8
    alpha[alpha < .04] = 0
    save(a, sys.argv[3], int(sys.argv[4]), alpha)
    print('détouré, fond', bg.round())
