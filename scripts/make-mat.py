# 파일 검사 "작업대" 바닥 그림: 1cm 눈금 매트 (한 장 = 1400mm, 이어 붙여도 표 안 남)
import numpy as np
from PIL import Image, ImageFilter
N, MM = 2100, 1400
k = N / MM
rng = np.random.default_rng(5)
def soft(r, a):
    n = Image.fromarray((rng.random((N, N)) * 255).astype("uint8"))
    n = Image.fromarray(np.tile(np.array(n), (3, 3))).filter(ImageFilter.GaussianBlur(r)).crop((N, N, 2 * N, 2 * N))
    v = np.array(n).astype(float)
    return (v - v.mean()) / (v.std() + 1e-6) * a
g = np.zeros((N, N, 3)) + [38, 98, 88]
g += (soft(1.0, 1.6) + soft(60, 2.2))[..., None]
pos = (np.arange(N) + 0.5) / k
def lines(step, w):
    d = np.abs((pos + step / 2) % step - step / 2)
    return np.clip((w / 2 - d) * k + 0.5, 0, 1)
a = lines(10, 0.5) * 0.3
b = lines(50, 0.9) * 0.62
m = np.maximum(a, b)
al = np.maximum(m[None, :], m[:, None])[..., None]
g = g * (1 - al) + np.array([188, 214, 203]) * al
Image.fromarray(np.clip(g, 0, 255).astype("uint8")).save("public/assets/pv-top-mat.webp", quality=84, method=6)
