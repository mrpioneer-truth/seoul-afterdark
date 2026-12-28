"""tools/render.c로 괴물·투사체·앵커를 렌더링해 assets/beasts/*.png 시트로 굽는다.

  gcc -O3 -march=native -ffast-math -fopenmp tools/render.c -lm -o render
  python tools/bake.py ./render

시트 한 줄에 14칸: 0~7 걷기, 8~10 숨 들이쉬기, 11~13 내뱉기. 폭·높이·원점은 src/beasts.js의 SHEETS와 같다."""
import pathlib, subprocess, sys
import numpy as np
from PIL import Image

OUT = pathlib.Path(__file__).resolve().parent.parent / "assets/beasts"
SIZE = [(114, 122, -2), (210, 156, 16), (138, 170, 12), (172, 126, 8), (184, 176, 14), (220, 140, -6), (324, 198, 0)]
ATTACK = [(.15, -.5), (.40, -1.0), (.65, -1.15), (1, .6), (1, 1.0), (.55, .5)]
BAYER = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - .47)
INK = (11, 9, 24)


def render(z, phase, a, lean, w, h, sc=1, ox=0, stage=0, ss=3):
    raw = subprocess.run([sys.argv[1], *map(str, (z, phase, a, lean, w, h, sc, ox, stage, ss))], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(h, w, 4).copy()


def bake(name, frames, colors, outline=True, dither=13):
    h, w = frames[0].shape[:2]
    sheet = np.concatenate(frames, 1).astype(np.float32)
    mask = sheet[..., 3] > 0
    n = np.tile(BAYER, (h // 4 + 1, sheet.shape[1] // 4 + 1))[:h, : sheet.shape[1], None]
    rgb = np.clip(sheet[..., :3] + n * dither, 0, 255).astype(np.uint8)
    px = Image.fromarray(rgb[mask][None])
    pal = px.quantize(colors, method=Image.Quantize.MEDIANCUT, kmeans=3)
    flat = np.array(px.quantize(palette=pal, dither=0).convert("RGB"))[0]
    out = np.zeros((*mask.shape, 4), np.uint8)
    out[mask, :3], out[mask, 3] = flat, 255
    if outline:
        edge = np.zeros_like(mask)
        for f in range(len(frames)):
            m = mask[:, f * w: f * w + w]
            g = np.zeros_like(m)
            g[1:] |= m[:-1]; g[:-1] |= m[1:]; g[:, 1:] |= m[:, :-1]; g[:, :-1] |= m[:, 1:]
            edge[:, f * w: f * w + w] = g & ~m
        out[edge] = (*INK, 255)
    im = Image.fromarray(out).quantize(255, method=Image.Quantize.FASTOCTREE) if colors < 250 else Image.fromarray(out)
    im.save(OUT / f"{name}.png")
    print(name, im.size, (OUT / f"{name}.png").stat().st_size // 1024, "KB", flush=True)


OUT.mkdir(parents=True, exist_ok=True)
only = sys.argv[2] if len(sys.argv) > 2 else "0123456as"
for z, (w, h, ox) in enumerate(SIZE):
    if str(z) not in only:
        continue
    f = [render(z, i / 8, 0, 0, w, h, ox=ox) for i in range(8)]
    f += [render(z, .22 + i * .015, a, t, w, h, ox=ox) for i, (a, t) in enumerate(ATTACK)]
    bake(f"b{z}", f, 56)
if "s" in only:
    for k in (0, 1, 2, 4, 6):
        bake(f"s{k}", [render(8, i / 8, 0, 0, 32, 32, stage=k) for i in range(8)], 24)
if "a" in only:
    bake("anchor", [render(7, .1, a, 0, 84, 84, stage=s) for s in range(7) for a in (0, .5, 1)], 60, outline=False, dither=8)
