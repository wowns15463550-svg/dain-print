# (2026-12-24 23시) 기계 그림(items)은 이제 안 씀: 사무실 가구는 src/book/office.ts가 입체로 만듦. 벽 · 문 · 바닥만 이 방법
# 책 미리보기 '작업대' 배경: 인쇄소 방 재료 만들기 (한 번만 돌리면 됨, 배포 때는 안 씀)
# 원본(힉스필드 gpt_image_2_5, 매장 사진은 분위기 참고만, 상표 없음)을 폴더에 tmp-sh-{이름}.webp로 받아 두고: python3 make-shop-room.py 폴더
#   door 133231_1dbe7610 / wall 133224_7bc46597 / press 133229_a4ed0002 / offset 133228_96a69e65 / cutter 133223_9b98df93
#   binder 133223_87cd09ae / rack 133229_c1210da5 / table 133230_07791b84 / pallet 133233_599320cf / floor 133233_4ff14f0f (모두 hf_20261224_)
import sys, json, cv2, numpy as np
from PIL import Image
D = sys.argv[1] + "/tmp-sh-"
OUT = "public/assets/pv-shop-"
read = lambda k: np.asarray(Image.open(D + k + ".webp").convert("RGBA"))
# 벽 두 장 (바닥 띠 · 천장 · 옆벽은 잘라냄)
for k, (x0, y0, x1, y1) in {"door": (78, 168, 3762, 1886), "wall": (0, 0, 3840, 1934)}.items():
    c = read(k)[y0:y1, x0:x1, :3]
    c = cv2.resize(c, (2560, 1254), interpolation=cv2.INTER_AREA).astype(np.float32)
    # 두 벽의 흰색을 비슷하게 (LED 불빛이라 살짝 차갑게)
    ref = np.median(c[500:800, 60:200].reshape(-1, 3), axis=0)
    c = np.clip(c * (np.array([226, 227, 228]) / ref), 0, 255).astype(np.uint8)
    Image.fromarray(c).save(OUT + k + ".webp", quality=80, method=6)
f = read("floor")[..., :3]
Image.fromarray(cv2.resize(f, (768, 768), interpolation=cv2.INTER_AREA)).save(OUT + "floor.webp", quality=78, method=6)
# 기계 오려내기
wide = {"press": 33, "rack": 24, "cutter": 20, "offset": 13.8, "binder": 16.5, "table": 17.5, "pallet": 10.5}
spr = {}
for k, w in wide.items():
    im = read(k).copy()
    if im[..., 3].min() > 250:
        g = im[..., :3].min(2)
        bg = (g >= 250).astype(np.uint8)
        n, lab, st, _ = cv2.connectedComponentsWithStats(bg, connectivity=4)
        edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        m = np.isin(lab, list(edge))
        if k == "table":  # 상판 아래 다리 사이로 보이는 빈 곳
            for i in range(1, n):
                if st[i, 1] > im.shape[0] * 0.36 and st[i, 4] > 400: m |= lab == i
        a = cv2.erode((~m).astype(np.uint8) * 255, np.ones((3, 3), np.uint8))
        im[..., 3] = cv2.GaussianBlur(a, (0, 0), 0.8)
    n, lab, st, _ = cv2.connectedComponentsWithStats((im[..., 3] > 60).astype(np.uint8))
    for i in range(1, n):
        if st[i, 4] < 500: im[lab == i] = 0
    ys, xs = np.where(im[..., 3] > 60)
    im = im[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    r = w * 58 / im.shape[1]
    a = im[..., 3:].astype(np.float32) / 255
    p = cv2.resize(im[..., :3] * a, None, fx=r, fy=r, interpolation=cv2.INTER_AREA)
    a = cv2.resize(a[..., 0], (p.shape[1], p.shape[0]), interpolation=cv2.INTER_AREA)[..., None]
    spr[k] = np.dstack([np.clip(p / np.maximum(a, 1e-3), 0, 255), a * 255]).astype(np.uint8)
AW, P = 2048, 6
x = y = P
row = 0
pos = {}
for k in sorted(spr, key=lambda k: -spr[k].shape[0]):
    h, w = spr[k].shape[:2]
    if x + w + P > AW: x, y, row = P, y + row + P, 0
    pos[k] = (x, y, w, h)
    x += w + P
    row = max(row, h)
AH = y + row + P
at = np.zeros((AH, AW, 4), np.uint8)
for k, (x, y, w, h) in pos.items(): at[y:y + h, x:x + w] = spr[k]
Image.fromarray(at).save(OUT + "items.webp", quality=82, alpha_quality=90, method=6)
print(AW, AH)
print(json.dumps({k: [round(v, 5) for v in (x / AW, y / AH, w / AW, h / AH)] + [wide[k], round(wide[k] * h / w, 2)] for k, (x, y, w, h) in pos.items()}))
