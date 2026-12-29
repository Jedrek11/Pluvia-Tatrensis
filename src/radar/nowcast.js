// Prognoza opadu na najbliższą godzinę z samego ruchu opadów na radarze:
// 1) porównujemy kolejne mapy i szukamy, dokąd przesunął się każdy fragment deszczu,
// 2) wygładzamy te przesunięcia w ciągłe pole ruchu,
// 3) przesuwamy ostatnią mapę dalej z tą samą prędkością.
// Metoda nie widzi opadów, które dopiero powstaną, ani tych, które wygasną.
import { SZER, WYS, BRAK, PROG } from './siatka.js';

const Z = 3; // zmniejszenie siatki do szukania ruchu (ok. 3 km)
const MW = Math.floor(SZER / Z);
const MH = Math.floor(WYS / Z);
const BLOK = 28;
const SKOK = 12;
const ZASIEG = 11; // największe przesunięcie w kratkach na 15 min, ok. 130 km/h

function zmniejsz(m) {
  const w = new Float32Array(MW * MH);
  for (let r = 0; r < MH; r++)
    for (let k = 0; k < MW; k++) {
      let s = 0;
      for (let a = 0; a < Z; a++)
        for (let b = 0; b < Z; b++) {
          const v = m[(r * Z + a) * SZER + k * Z + b];
          if (v !== BRAK) s += v;
        }
      w[r * MW + k] = s / (Z * Z);
    }
  return w;
}

/**
 * Pole ruchu z map oddalonych o 15 min (od najstarszej do najnowszej).
 * Zwraca przesunięcia w pikselach pełnej siatki na minutę.
 */
export function poleRuchu(mapy) {
  const male = mapy.map(zmniejsz);
  const bok = 2 * ZASIEG + 1;
  const wektory = [];
  for (let r0 = 0; r0 + BLOK <= MH; r0 += SKOK) {
    for (let k0 = 0; k0 + BLOK <= MW; k0 += SKOK) {
      const wynik = new Float32Array(bok * bok);
      let masa = 0;
      for (let p = 1; p < male.length; p++) {
        const A = male[p - 1];
        const B = male[p];
        let sb = 0, sbb = 0, mokre = 0;
        for (let r = r0; r < r0 + BLOK; r++)
          for (let k = k0; k < k0 + BLOK; k++) {
            const b = B[r * MW + k];
            sb += b; sbb += b * b;
            if (b > PROG / 2) mokre++;
          }
        if (mokre < 12) continue;
        const n = BLOK * BLOK;
        const varB = sbb - (sb * sb) / n;
        masa += mokre;
        for (let dy = -ZASIEG; dy <= ZASIEG; dy++)
          for (let dx = -ZASIEG; dx <= ZASIEG; dx++) {
            if (dx * dx + dy * dy > ZASIEG * ZASIEG) continue;
            let sa = 0, saa = 0, sab = 0;
            for (let r = r0; r < r0 + BLOK; r++) {
              const ra = r - dy;
              if (ra < 0 || ra >= MH) continue;
              for (let k = k0; k < k0 + BLOK; k++) {
                const ka = k - dx;
                if (ka < 0 || ka >= MW) continue;
                const a = A[ra * MW + ka];
                if (a === 0) continue;
                sa += a; saa += a * a; sab += a * B[r * MW + k];
              }
            }
            const varA = saa - (sa * sa) / n;
            if (varA > 0 && varB > 0)
              wynik[(dy + ZASIEG) * bok + dx + ZASIEG] +=
                (mokre * (sab - (sa * sb) / n)) / Math.sqrt(varA * varB);
          }
      }
      if (!masa) continue;
      let naj = -1, gdzie = 0;
      for (let i = 0; i < wynik.length; i++) if (wynik[i] > naj) { naj = wynik[i]; gdzie = i; }
      const zgodnosc = naj / masa;
      if (zgodnosc < 0.45) continue;
      const gx = gdzie % bok, gy = (gdzie / bok) | 0;
      const dopasuj = (m, s, p) => {
        const d = m - 2 * s + p;
        return d < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (m - p)) / d)) : 0;
      };
      const ux = gx > 0 && gx < bok - 1 ? dopasuj(wynik[gdzie - 1], naj, wynik[gdzie + 1]) : 0;
      const uy = gy > 0 && gy < bok - 1 ? dopasuj(wynik[gdzie - bok], naj, wynik[gdzie + bok]) : 0;
      wektory.push({
        k: k0 + BLOK / 2, r: r0 + BLOK / 2,
        dx: gx - ZASIEG + ux, dy: gy - ZASIEG + uy,
        waga: Math.sqrt(masa) * zgodnosc * zgodnosc,
      });
    }
  }

  // Odrzucamy wektory odstające od mediany: to zwykle zakłócenia radaru.
  const mediana = (t) => { const s = [...t].sort((a, b) => a - b); return s[s.length >> 1] ?? 0; };
  const mx = mediana(wektory.map((w) => w.dx));
  const my = mediana(wektory.map((w) => w.dy));
  const dobre = wektory.filter((w) => Math.hypot(w.dx - mx, w.dy - my) < 6);

  // Wygładzenie wagami Gaussa na rzadkiej siatce, z medianą jako tłem.
  const GS = 8;
  const gw = Math.ceil(MW / GS) + 1, gh = Math.ceil(MH / GS) + 1;
  const vx = new Float32Array(gw * gh), vy = new Float32Array(gw * gh);
  const dwaS2 = 2 * 24 * 24;
  for (let r = 0; r < gh; r++)
    for (let k = 0; k < gw; k++) {
      let s = 0.5, x = 0.5 * mx, y = 0.5 * my;
      for (const w of dobre) {
        const d2 = (w.k - k * GS) ** 2 + (w.r - r * GS) ** 2;
        const g = w.waga * Math.exp(-d2 / dwaS2);
        s += g; x += g * w.dx; y += g * w.dy;
      }
      vx[r * gw + k] = ((x / s) * Z) / 15;
      vy[r * gw + k] = ((y / s) * Z) / 15;
    }
  return { vx, vy, gw, gh, krok: GS * Z, ile: dobre.length };
}

export function predkosc(p, x, y) {
  const gx = Math.max(0, Math.min(p.gw - 1.001, x / p.krok));
  const gy = Math.max(0, Math.min(p.gh - 1.001, y / p.krok));
  const k = gx | 0, r = gy | 0, fx = gx - k, fy = gy - r, i = r * p.gw + k;
  const m = (t) =>
    (t[i] * (1 - fx) + t[i + 1] * fx) * (1 - fy) + (t[i + p.gw] * (1 - fx) + t[i + p.gw + 1] * fx) * fy;
  return [m(p.vx), m(p.vy)];
}

/** Kolejne mapy co `krokMin` minut, aż do `ile` kroków w przód. */
export function przesuwaj(mapa, pole, krokMin, ile) {
  const n = SZER * WYS;
  // Skąd przyleciał deszcz do każdego piksela: cofamy się po polu ruchu krok po kroku.
  const px = new Float32Array(n), py = new Float32Array(n);
  for (let i = 0; i < n; i++) { px[i] = i % SZER; py[i] = (i / SZER) | 0; }
  const wynik = [];
  for (let s = 0; s < ile; s++) {
    const m = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const [ux, uy] = predkosc(pole, px[i], py[i]);
      const x = (px[i] -= ux * krokMin);
      const y = (py[i] -= uy * krokMin);
      if (x < 0 || y < 0 || x >= SZER - 1 || y >= WYS - 1) { m[i] = BRAK; continue; }
      const k = x | 0, r = y | 0, fx = x - k, fy = y - r, j = r * SZER + k;
      const a = mapa[j], b = mapa[j + 1], c = mapa[j + SZER], d = mapa[j + SZER + 1];
      m[i] = a === BRAK || b === BRAK || c === BRAK || d === BRAK
        ? BRAK
        : Math.round((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy);
    }
    wynik.push(m);
  }
  return wynik;
}

/**
 * Opad w punkcie: natężenie oraz szansa, czyli jaka część okolicy jest mokra.
 * Okolica rośnie z wyprzedzeniem, bo im dalej w przyszłość, tym większy błąd położenia.
 */
export function wPunkcie(mapa, x, y, minutyNaprzod = 0) {
  const promien = 1.5 + 0.2 * Math.max(0, minutyNaprzod);
  const R = Math.ceil(promien);
  const kx = Math.round(x), ky = Math.round(y);
  let mokre = 0, ile = 0, blisko = 0, bliskoIle = 0;
  for (let dy = -R; dy <= R; dy++)
    for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy > promien * promien) continue;
      const a = kx + dx, b = ky + dy;
      if (a < 0 || b < 0 || a >= SZER || b >= WYS) continue;
      const v = mapa[b * SZER + a];
      if (v === BRAK) continue;
      ile++;
      if (v >= PROG) mokre++;
      if (dx * dx + dy * dy <= 2) { blisko += v; bliskoIle++; }
    }
  if (!ile || !bliskoIle) return null;
  return { bajt: blisko / bliskoIle, szansa: mokre / ile };
}
