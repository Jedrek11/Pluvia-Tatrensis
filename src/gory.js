// Opad z modeli w górach, tam gdzie radar go nie widzi. Sprawdzone na słowackich stacjach powyżej
// 1000 m (grudzień 2026): radar widział 36% opadów, a pojedynczy model przy pustym radarze miał rację
// w ok. 40% przypadków. Dlatego pytamy wszystkie modele i pokazujemy opad dopiero, gdy większość się zgadza.
import { SZER, WYS, doPiksela, koduj } from './radar/siatka.js';
import { ZRODLA } from './zrodla.js';
import { MIN } from './pomoc.js';

const GODZ = 60 * MIN;
const WAZNE = 3 * GODZ; // modele liczą się co 3–6 godzin, a darmowy limit zapytań jest dzienny
const SCHOWEK = 'pluvia-gory';
export const ZGODA = 0.6; // tak samo jak w odpowiedzi „Możliwy śnieg”

// Tatry, Niżne Tatry, Babia Góra i okolice; węzły co ok. 9 km.
const LON0 = 18.8, D_LON = 0.12, N_LON = 20;
const LAT0 = 48.7, D_LAT = 0.08, N_LAT = 15;
const OD_M = 650, DO_M = 850; // poniżej radar radzi sobie lepiej, więc nic nie dokładamy

const [K0, W0] = doPiksela(LON0, LAT0 + D_LAT * (N_LAT - 1)).map(Math.ceil);
const [K1, W1] = doPiksela(LON0 + D_LON * (N_LON - 1), LAT0).map(Math.floor);
const OKNO = { k0: K0, w0: W0, szer: K1 - K0, wys: W1 - W0 };

let maska = null; // 0–1 dla pikseli okna
let wezly = null; // dla każdego piksela: numer węzła i ułamki położenia
let dane = null; // {pobrane, czasy, udzial: [godzina][węzeł], mm: [godzina][węzeł]}
const gotowe = new Map(); // godzina -> warstwa

function przygotujMaske(wysokosci) {
  if (maska) return;
  const ile = OKNO.szer * OKNO.wys;
  maska = new Float32Array(ile);
  wezly = { nr: new Uint16Array(ile), fx: new Float32Array(ile), fy: new Float32Array(ile) };
  const [kL] = doPiksela(LON0, LAT0), naLon = (doPiksela(LON0 + 1, LAT0)[0] - kL) * D_LON;
  const granice = Array.from({ length: N_LAT }, (_, j) => doPiksela(LON0, LAT0 + j * D_LAT)[1]);
  for (let w = 0; w < OKNO.wys; w++) {
    const wiersz = OKNO.w0 + w;
    let j = 0;
    while (j < N_LAT - 2 && granice[j + 1] > wiersz) j++;
    const fy = Math.max(0, Math.min(1, (granice[j] - wiersz) / (granice[j] - granice[j + 1])));
    for (let k = 0; k < OKNO.szer; k++) {
      const i = w * OKNO.szer + k, x = Math.min(N_LON - 1.001, (OKNO.k0 + k - kL) / naLon);
      const m = wysokosci[wiersz * SZER + OKNO.k0 + k] * 12;
      maska[i] = Math.max(0, Math.min(1, (m - OD_M) / (DO_M - OD_M)));
      wezly.nr[i] = j * N_LON + Math.floor(x);
      wezly.fx[i] = x % 1;
      wezly.fy[i] = fy;
    }
  }
}

const mediana = (t) => { const s = [...t].sort((a, b) => a - b), n = s.length >> 1; return s.length % 2 ? s[n] : (s[n - 1] + s[n]) / 2; };

/** Ile modeli widzi opad i ile go średnio dają. Potrzebujemy co najmniej 4 głosów. */
export function glosy(opady) {
  const t = opady.filter((v) => v != null);
  return t.length < 4 ? { udzial: 0, mm: 0 } : { udzial: t.filter((v) => v >= 0.1).length / t.length, mm: mediana(t) };
}

export async function przygotujGory(wysokosci) {
  przygotujMaske(wysokosci);
  const teraz = Date.now();
  if (!dane) try { dane = JSON.parse(localStorage.getItem(SCHOWEK)); } catch { /* zepsuty schowek: pobieramy od nowa */ }
  if (dane && teraz - dane.pobrane < WAZNE) return;
  // Pytamy tylko o węzły, przy których są góry.
  const potrzebne = new Set();
  maska.forEach((m, i) => { if (m > 0) for (const d of [0, 1, N_LON, N_LON + 1]) potrzebne.add(wezly.nr[i] + d); });
  const lista = [...potrzebne].sort((a, b) => a - b);
  const q = new URLSearchParams({
    latitude: lista.map((n) => (LAT0 + D_LAT * Math.floor(n / N_LON)).toFixed(2)).join(),
    longitude: lista.map((n) => (LON0 + D_LON * (n % N_LON)).toFixed(2)).join(),
    hourly: 'precipitation', models: ZRODLA.map((z) => z.id).join(), timeformat: 'unixtime', past_hours: 2, forecast_hours: 7,
  });
  const o = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
  if (!o.ok) throw new Error(`opad w górach ${o.status}`);
  const d = await o.json();
  const czasy = d[0].hourly.time.slice(0, -1).map((t) => t * 1000);
  const udzial = [], mm = [];
  czasy.forEach((_, g) => {
    const u = Array(N_LON * N_LAT).fill(0), m = Array(N_LON * N_LAT).fill(0);
    lista.forEach((n, p) => {
      // Open-Meteo podaje sumę za minioną godzinę, więc bierzemy następny wpis (jak w zrodla.js).
      const w = glosy(ZRODLA.map((z) => d[p].hourly[`precipitation_${z.id}`]?.[g + 1]));
      u[n] = Math.round(w.udzial * 100) / 100; m[n] = Math.round(w.mm * 100) / 100;
    });
    udzial.push(u); mm.push(m);
  });
  dane = { pobrane: teraz, czasy, udzial, mm };
  gotowe.clear();
  try { localStorage.setItem(SCHOWEK, JSON.stringify(dane)); } catch { /* bez schowka też działa */ }
}

const R_CELU = 10; // px; tyle wokół celu liczy się prognoza dokładnie dla niego
const od0do1 = (v) => Math.max(0, Math.min(1, v));

/**
 * Warstwa dla danej chwili: okno siatki radaru z natężeniem (bajt) i kryciem 0–1.
 * cel: {lon, lat, udzial, mm} z prognozy dla wybranego miejsca. Węzły leżą co 9 km, więc bez niego mapa
 * potrafiłaby milczeć tam, gdzie panel obok mówi „Możliwy śnieg”.
 */
export function opadWGorach(ms, cel = null) {
  if (!maska || !dane) return null;
  const g = dane.czasy.findIndex((t) => t <= ms && ms < t + GODZ);
  if (g < 0) return null;
  const klucz = JSON.stringify([g, cel]);
  if (gotowe.has(klucz)) return gotowe.get(klucz);
  if (gotowe.size > 40) gotowe.clear();
  const [ck, cw] = cel ? doPiksela(cel.lon, cel.lat) : [];
  const bajty = new Uint8Array(maska.length), krycie = new Float32Array(maska.length);
  const u = dane.udzial[g], m = dane.mm[g];
  let ile = 0;
  for (let i = 0; i < maska.length; i++) {
    if (!maska[i]) continue;
    const n = wezly.nr[i], x = wezly.fx[i], y = wezly.fy[i];
    const srednio = (t) => (t[n] * (1 - x) + t[n + 1] * x) * (1 - y) + (t[n + N_LON] * (1 - x) + t[n + N_LON + 1] * x) * y;
    let zgoda = srednio(u), v = srednio(m);
    if (cel) {
      const d = Math.hypot(OKNO.k0 + (i % OKNO.szer) - ck, OKNO.w0 + Math.floor(i / OKNO.szer) - cw) / R_CELU;
      if (d < 1) { const s = 1 - d * d * (3 - 2 * d); zgoda += (cel.udzial - zgoda) * s; v += (cel.mm - v) * s; }
    }
    const brzeg = od0do1((zgoda - ZGODA + 0.1) / 0.1) * od0do1((v - 0.05) / 0.05); // poza progiem kolor łagodnie gaśnie
    if (!brzeg) continue;
    if (brzeg === 1) bajty[i] = koduj(v);
    krycie[i] = maska[i] * brzeg * (0.55 + 0.45 * od0do1((zgoda - ZGODA) / (1 - ZGODA))); // pełna zgoda modeli = mocniejszy kolor
    ile++;
  }
  const w = ile ? { ...OKNO, bajty, krycie } : null;
  gotowe.set(klucz, w);
  return w;
}

/** Czy w tym miejscu dokładamy opad z modeli. */
export function wGorach(lon, lat) {
  if (!maska) return false;
  const [k, w] = doPiksela(lon, lat).map(Math.round);
  const x = k - OKNO.k0, y = w - OKNO.w0;
  return x >= 0 && y >= 0 && x < OKNO.szer && y < OKNO.wys && w < WYS && maska[y * OKNO.szer + x] > 0.5;
}
