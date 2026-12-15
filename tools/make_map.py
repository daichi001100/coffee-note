#!/usr/bin/env python3
"""Natural Earth (world-atlas countries-50m, public domain) -> 太平洋中心の世界地図データ。

使い方: python3 -I make_map.py <countries-50m.json> <出力 13_map.js>

- 投影はミラー図法。左端を西経18度付近で切り、参考画像と同じく
  アフリカが左、アメリカ大陸が右に来るようにする。
- ポリゴンは切らずに丸ごと左右どちらかへ寄せる(グリーンランドとアイスランドは右)。
- 境界は TopoJSON の arc 単位で単純化するので、隣り合う国の間に隙間ができない。
"""
import json
import math
import sys

SRC, OUT = sys.argv[1], sys.argv[2]

L0 = -18.0          # 地図左端の経度
S = 3.0             # 1度あたりの単位数
LAT_TOP = 80.0
LAT_BOTTOM = -58.0
TOL = 0.14          # 単純化の許容誤差(度)
MIN_AREA = 0.10     # これより小さい島は捨てる(平方度)


def miller(lat):
    return 1.25 * math.log(math.tan(math.pi / 4 + 0.4 * math.radians(lat)))


Y_TOP = math.degrees(miller(LAT_TOP))
Y_BOT = math.degrees(miller(LAT_BOTTOM))
W = 366 * S
H = (Y_TOP - Y_BOT) * S


def proj(lon, lat):
    lat = max(min(lat, 89.0), -89.0)
    return ((lon - L0) * S, (Y_TOP - math.degrees(miller(lat))) * S)


T = json.load(open(SRC))
sc, tr = T["transform"]["scale"], T["transform"]["translate"]

raw = []
for arc in T["arcs"]:
    x = y = 0
    pts = []
    for dx, dy in arc:
        x += dx
        y += dy
        pts.append((x * sc[0] + tr[0], y * sc[1] + tr[1]))
    raw.append(pts)


def unwrap(pts):
    out = [pts[0]]
    for lon, lat in pts[1:]:
        prev = out[-1][0]
        while lon - prev > 180:
            lon -= 360
        while lon - prev < -180:
            lon += 360
        out.append((lon, lat))
    return out


def dp(pts, tol):
    """Douglas-Peucker。始点と終点は必ず残す。"""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]
        bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        den = math.hypot(dx, dy)
        best, idx = -1, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            d = abs(dy * (px - ax) - dx * (py - ay)) / den if den else math.hypot(px - ax, py - ay)
            if d > best:
                best, idx = d, i
        if best > tol and idx > 0:
            keep[idx] = True
            stack.append((a, idx))
            stack.append((idx, b))
    return [p for p, k in zip(pts, keep) if k]


arcs = [dp(unwrap(a), TOL) for a in raw]


def ring_pts(ring):
    pts = []
    for i in ring:
        seg = arcs[i] if i >= 0 else arcs[~i][::-1]
        pts.extend(seg if not pts else seg[1:])
    return unwrap(pts)


def area(pts):
    s = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        s += x1 * y2 - x2 * y1
    return abs(s) / 2


def fmt(v):
    s = ("%.1f" % v).rstrip("0").rstrip(".")
    if s in ("-0", ""):
        s = "0"
    if s.startswith("0."):
        s = s[1:]
    elif s.startswith("-0."):
        s = "-" + s[2:]
    return s


def path(pts, close=True):
    """相対座標で短く書き出す。丸め誤差は絶対位置で吸収する。"""
    x0, y0 = proj(*pts[0])
    cx, cy = round(x0, 1), round(y0, 1)
    out = ["M%s %s" % (fmt(cx), fmt(cy))]
    seg = []
    for lon, lat in pts[1:]:
        x, y = proj(lon, lat)
        x, y = round(x, 1), round(y, 1)
        dx, dy = round(x - cx, 1), round(y - cy, 1)
        if dx == 0 and dy == 0:
            continue
        a, b = fmt(dx), fmt(dy)
        seg.append(a + ("" if b.startswith("-") else " ") + b)
        cx, cy = x, y
    if not seg:
        return ""
    out.append("l" + " ".join(seg))
    if close:
        out.append("z")
    return "".join(out)


def shift_for(lon_mean):
    k = 0
    while lon_mean + k < L0:
        k += 360
    while lon_mean + k >= L0 + 360:
        k -= 360
    return k


# 地図上で強調する産地(名前は world-atlas 表記)
COFFEE = {
    "Ethiopia": "ET", "Kenya": "KE", "Tanzania": "TZ", "Uganda": "UG", "Rwanda": "RW",
    "Yemen": "YE", "India": "IN", "China": "CN", "Vietnam": "VN", "Indonesia": "ID",
    "Australia": "AU", "Mexico": "MX", "Guatemala": "GT", "El Salvador": "SV",
    "Honduras": "HN", "Nicaragua": "NI", "Costa Rica": "CR", "Panama": "PA",
    "Jamaica": "JM", "Colombia": "CO", "Ecuador": "EC", "Peru": "PE", "Brazil": "BR",
    "N. Mariana Is.": "MP",
}
# 国の一部だけが産地のもの: (国名, 緯度範囲, 経度範囲) -> コード
PARTS = [
    ("France", (-21.6, -20.7), (55.0, 56.0), "RE"),
    ("Japan", (24.0, 28.0), (122.5, 129.6), "OK"),
    ("United States of America", (18.5, 22.6), (-161.0, -154.0), "HI"),
]
# 小さくても残す島の範囲 (緯度, 経度)
KEEP = [
    ((-21.6, -20.7), (55.0, 56.0)),      # レユニオン
    ((13.8, 20.8), (144.5, 146.2)),      # マリアナ諸島
    ((18.5, 22.6), (-161.0, -154.0)),    # ハワイ
    ((24.0, 28.0), (122.5, 129.6)),      # 沖縄・先島
    ((17.5, 18.8), (-78.6, -76.0)),      # ジャマイカ
]


def must_keep(pts):
    lon = sum(p[0] for p in pts) / len(pts)
    lat = sum(p[1] for p in pts) / len(pts)
    for (la, lb), (lo, lp) in KEEP:
        if la <= lat <= lb and lo <= lon <= lp:
            return True
    return False


land_parts = []
coffee_parts = {}
ref_count = {}

for g in T["objects"]["countries"]["geometries"]:
    name = g.get("properties", {}).get("name", "")
    if name in ("Antarctica", "Fr. S. Antarctic Lands"):
        continue
    if g["type"] == "Polygon":
        polys = [g["arcs"]]
    elif g["type"] == "MultiPolygon":
        polys = g["arcs"]
    else:
        continue
    code = COFFEE.get(name)
    for poly in polys:
        for ring in poly:
            for i in ring:
                a = i if i >= 0 else ~i
                ref_count[a] = ref_count.get(a, 0) + 1
        outer = ring_pts(poly[0])
        if area(outer) < MIN_AREA and not must_keep(outer):
            continue
        mean_lon = sum(p[0] for p in outer) / len(outer)
        mean_lat = sum(p[1] for p in outer) / len(outer)
        k = shift_for(mean_lon)
        pieces = []
        for ring in poly:
            pts = ring_pts(ring)
            if ring is not poly[0] and area(pts) < MIN_AREA:
                continue
            pts = [(lon + k, lat) for lon, lat in pts]
            d = path(pts)
            if d:
                pieces.append(d)
        target = code
        if not target:
            for nm, (la, lb), (lo, lp), c in PARTS:
                if nm == name and la <= mean_lat <= lb and lo <= mean_lon <= lp:
                    target = c
        if target:
            coffee_parts.setdefault(target, []).extend(pieces)
        else:
            land_parts.extend(pieces)

# 国境線: 2つのポリゴンから参照される arc
border_parts = []
for a, n in ref_count.items():
    if n < 2:
        continue
    pts = arcs[a]
    if len(pts) < 2:
        continue
    mean_lat = sum(p[1] for p in pts) / len(pts)
    if mean_lat < -60:
        continue
    k = shift_for(sum(p[0] for p in pts) / len(pts))
    d = path([(lon + k, lat) for lon, lat in pts], close=False)
    if d:
        border_parts.append(d)

data = {
    "L0": L0,
    "S": S,
    "W": W,
    "H": round(H, 1),
    "Y_TOP": round(Y_TOP, 4),
    "land": "".join(land_parts),
    "borders": "".join(border_parts),
    "coffee": {k: "".join(v) for k, v in coffee_parts.items()},
}

with open(OUT, "w") as f:
    f.write("/* 生成ファイル: tools/make_map.py (Natural Earth 1:50m / public domain) */\n")
    f.write("const MAP_DATA=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")

print("W,H", W, round(H, 1))
print("land", len(data["land"]), "borders", len(data["borders"]))
print("coffee", {k: len(v) for k, v in data["coffee"].items()})
print("missing", sorted(set(COFFEE.values()) | {"RE", "OK", "HI"} - set(data["coffee"].keys())) if False else
      sorted((set(COFFEE.values()) | {"RE", "OK", "HI"}) - set(data["coffee"].keys())))
