# Panorama Tatr z Gubałówki: dla każdego kierunku najwyższy kąt nad horyzontem, osobno dla czterech odległości.
# Uruchamia się raz (python scripts/gran.py, wymaga numpy i Pillow) i zapisuje src/gran.js. Kafelki terenu trzyma w katalogu tymczasowym.
import io, math, json, os, tempfile, urllib.request
import numpy as np
from PIL import Image
CEL = os.path.join(os.path.dirname(__file__), '..', 'src', 'gran.js')
KESZ = os.path.join(tempfile.gettempdir(), 'pluvia-teren'); os.makedirs(KESZ, exist_ok=True)
LAT, LON, OCZY = 49.3078, 19.9355, 4
OD, DO, N = 134, 206, 289
Z = 12; R = 6371000
def kafel(lat, lon):
    n = 2**Z; x = (lon+180)/360*n; y = (1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n; return x, y
kesz = {}
def dane(x, y):
    if (x, y) not in kesz:
        p = os.path.join(KESZ, f'{Z}-{x}-{y}.npy')
        if not os.path.exists(p):
            r = urllib.request.Request(f'https://tiles.mapterhorn.com/{Z}/{x}/{y}.webp', headers={'User-Agent': 'Mozilla/5.0'})
            a = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(r, timeout=30).read())).convert('RGB')).astype(float)
            np.save(p, (a[..., 0]*256 + a[..., 1] + a[..., 2]/256 - 32768).astype('float32'))
        kesz[(x, y)] = np.load(p)
    return kesz[(x, y)]
def wys(lat, lon):
    x, y = kafel(lat, lon); a = dane(int(x), int(y)); s = a.shape[0]
    fx, fy = (x % 1)*s, (y % 1)*s; i, j = min(s-1, int(fx)), min(s-1, int(fy)); i2, j2 = min(s-1, i+1), min(s-1, j+1); u, v = fx-i, fy-j
    return (a[j, i]*(1-u)+a[j, i2]*u)*(1-v)+(a[j2, i]*(1-u)+a[j2, i2]*u)*v
h0 = wys(LAT, LON) + OCZY
PASMA = [(250, 3600), (3600, 7300), (7300, 10200), (10200, 34000)]
wynik = [[], [], [], []]; dale = []
for k in range(N):
    az = math.radians(OD + (DO-OD)*k/(N-1)); best = [(-9, 0)]*4
    for b, (a, c) in enumerate(PASMA):
        d = a
        while d < c:
            lat = LAT + math.degrees(d*math.cos(az)/R); lon = LON + math.degrees(d*math.sin(az)/(R*math.cos(math.radians(LAT))))
            kat = math.degrees(math.atan2(wys(lat, lon) - h0 - d*d/(2*R)*0.87, d))
            if kat > best[b][0]: best[b] = (kat, d)
            d += 10 if d < 7300 else 20 if d < 12000 else 45
    for b in range(4): wynik[b].append(round(float(best[b][0]), 3))
pasma = ',\n  '.join(json.dumps([max(-300, round(v * 100)) for v in p], separators=(',', ':')) for p in reversed(wynik))  # pod −3° nic już nie widać
open(CEL, 'w', encoding='utf8', newline='\n').write(f"""// Grań Tatr widziana z Gubałówki, policzona z modelu terenu Mapterhorn (scripts/gran.py). Kąt nad horyzontem w setnych stopnia,
// co 0,25° od azymutu {OD}° do {DO}°. Od najdalszego pasma do najbliższego, żeby rysować po kolei.
export const AZYMUT_OD = {OD}, AZYMUT_DO = {DO};
export const GIEWONT = 180.9; // tu stoi krzyż
export const PASMA = [
  {pasma},
];
""")
print('gotowe, kafelków terenu:', len(kesz))
