"""Nettoie le fond bleu de la vidéo : loin des chiens, le fond devient un bleu parfaitement uni
(fini les taches de compression). Les poils et quelques pixels autour restent d'origine."""
import subprocess, sys
import numpy as np

src, dst = sys.argv[1], sys.argv[2]
SHIFT = float(sys.argv[3]) if len(sys.argv) > 3 else 0   # 0 = bleu de la vidéo · 1 = bleu du site
SITE = np.array([70, 118, 246], np.float32)            # #4676F6
N = int(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=width', '-of', 'csv=p=0', src],
                       capture_output=True, text=True).stdout.split()[0])   # vidéo carrée : son côté
KEEP, BLEND = round(3 * N / 1440), round(6 * N / 1440)   # px gardés d'origine autour des poils, puis fondu vers l'uni

def shifts(a):
    p = np.pad(a, 1, mode='edge')
    return [p[1 + dy:1 + dy + a.shape[0], 1 + dx:1 + dx + a.shape[1]] for dy in (-1, 0, 1) for dx in (-1, 0, 1) if dy or dx]

dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', src, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{N}x{N}', '-r', '24', '-i', '-',
                        '-c:v', 'libx264', '-crf', '17', '-preset', 'slow', '-tune', 'film', '-g', '12', '-pix_fmt', 'yuv420p',
                        '-movflags', '+faststart', dst], stdin=subprocess.PIPE)
flat = None; n = 0
while True:
    buf = dec.stdout.read(N * N * 3)
    if len(buf) < N * N * 3: break
    f = np.frombuffer(buf, np.uint8).reshape(N, N, 3).astype(np.float32)
    bn = f[..., 2] - np.maximum(f[..., 0], f[..., 1])
    if flat is None:                                   # une seule couleur pour toute la vidéo : pas de scintillement
        flat = np.median(f[bn > 100].reshape(-1, 3), axis=0)
    dog = bn < 90                                      # tout ce qui n'est pas franchement le fond
    dist = np.full((N, N), KEEP + BLEND + 1, np.float32); dist[dog] = 0
    reach = dog.copy()
    for k in range(1, KEEP + BLEND + 1):
        nx = reach.copy()
        for s in shifts(reach): nx |= s
        dist[nx & ~reach] = k; reach = nx
    w = np.clip((dist - KEEP) / BLEND, 0, 1)[..., None]
    out = f * (1 - w) + flat * w
    # le bleu du halo se rapproche du bleu du site, en proportion du « fond » dans chaque pixel
    bgness = np.clip((bn - 40) / 60, 0, 1)[..., None]
    out = out + (SITE - flat) * SHIFT * np.maximum(bgness, w)
    enc.stdin.write(np.clip(out + .5, 0, 255).astype(np.uint8).tobytes()); n += 1
enc.stdin.close(); enc.wait(); dec.wait()
print('frames', n, 'bleu uni', (flat + (SITE - flat) * SHIFT).round())
