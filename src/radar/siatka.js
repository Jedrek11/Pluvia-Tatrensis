// Siatka, na której trzymamy deszcz: Web Mercator nad Polską i Słowacją, piksel ok. 1 km w terenie.
const R_MERC = 6378137;
const D2R = Math.PI / 180;

export const mercX = (lon) => R_MERC * lon * D2R;
export const mercY = (lat) => R_MERC * Math.log(Math.tan(Math.PI / 4 + (lat * D2R) / 2));
const latZMercY = (y) => (2 * Math.atan(Math.exp(y / R_MERC)) - Math.PI / 2) / D2R;

const PIKSEL = 1650; // metry w Mercatorze
const X0 = mercX(12.6);
const Y0 = mercY(55.6);

export const SZER = Math.round((mercX(25.6) - X0) / PIKSEL);
export const WYS = Math.round((Y0 - mercY(47.6)) / PIKSEL);

const E = (X0 + SZER * PIKSEL) / R_MERC / D2R;
const S = latZMercY(Y0 - WYS * PIKSEL);
const W = 12.6;
const N = 55.6;

/** Narożniki dla warstwy obrazu w MapLibre: LG, PG, PD, LD. */
export const NAROZNIKI = [[W, N], [E, N], [E, S], [W, S]];

/** Ułamkowa pozycja (kolumna, wiersz) środka piksela dla współrzędnych. */
export function doPiksela(lon, lat) {
  return [(mercX(lon) - X0) / PIKSEL - 0.5, (Y0 - mercY(lat)) / PIKSEL - 0.5];
}

/** To samo dla współrzędnych MapLibre (0–1 na całym świecie). */
const OBWOD = 2 * Math.PI * R_MERC;
export const mercDoPiksela = (x, y) => [((x - 0.5) * OBWOD - X0) / PIKSEL - 0.5, (Y0 - (0.5 - y) * OBWOD) / PIKSEL - 0.5];
export const pikselDoMerc = (k, w) => [(X0 + (k + 0.5) * PIKSEL) / OBWOD + 0.5, 0.5 - (Y0 - (w + 0.5) * PIKSEL) / OBWOD];

export const pikselDoLonLat = (k, w) => [(X0 + (k + 0.5) * PIKSEL) / R_MERC / D2R, latZMercY(Y0 - (w + 0.5) * PIKSEL)];

export function wSiatce(lon, lat) {
  const [x, y] = doPiksela(lon, lat);
  return x >= 0 && y >= 0 && x <= SZER - 1 && y <= WYS - 1;
}

/** Ile kilometrów w terenie ma piksel na danej szerokości geograficznej. */
export const kmNaPiksel = (lat) => (PIKSEL * Math.cos(lat * D2R)) / 1000;

// Natężenie opadu trzymamy w jednym bajcie, w skali logarytmicznej.
// 0 = sucho, 255 = brak danych.
export const BRAK = 255;
const SKALA = 22;
export function koduj(mmh) {
  return mmh <= 0 ? 0 : Math.min(254, Math.round(SKALA * Math.log2(1 + 20 * mmh)));
}
export const dekoduj = (b) => (b === BRAK ? NaN : (2 ** (b / SKALA) - 1) / 20);

/** Od tego natężenia uznajemy, że pada (0,1 mm/h, jak najniższy próg na mapach IMGW). */
export const PROG_MMH = 0.1;
export const PROG = koduj(PROG_MMH);

// --- Przejście z odwzorowania IMGW (azymutalne równoodległościowe) na naszą siatkę ---
const R_KULI = 6370997;
const LON0 = 19.0926 * D2R;
const LAT0 = 52.3469 * D2R;
function aeqd(lon, lat) {
  const l = lon * D2R - LON0;
  const f = lat * D2R;
  const cosc = Math.sin(LAT0) * Math.sin(f) + Math.cos(LAT0) * Math.cos(f) * Math.cos(l);
  const c = Math.acos(Math.min(1, cosc));
  const k = c < 1e-9 ? 1 : c / Math.sin(c);
  return [
    R_KULI * k * Math.cos(f) * Math.sin(l),
    R_KULI * k * (Math.cos(LAT0) * Math.sin(f) - Math.sin(LAT0) * Math.cos(f) * Math.cos(l)),
  ];
}

let tablica = null;
function tablicaPrzejscia(where) {
  if (tablica) return tablica;
  // Skalę liczymy z narożników. Pola xscale/yscale w plikach IMGW są z nimi niezgodne
  // i przesuwałyby deszcz o ok. 4 km (sprawdzone na miastach z oficjalnej mapy IMGW).
  const { xsize, ysize } = where;
  const [xL, yG] = aeqd(where.UL_lon, where.UL_lat);
  const [xP, yD] = aeqd(where.LR_lon, where.LR_lat);
  const xscale = (xP - xL) / xsize;
  const yscale = (yG - yD) / ysize;
  tablica = new Int32Array(SZER * WYS);
  for (let w = 0; w < WYS; w++) {
    const lat = latZMercY(Y0 - (w + 0.5) * PIKSEL);
    for (let k = 0; k < SZER; k++) {
      const lon = (X0 + (k + 0.5) * PIKSEL) / R_MERC / D2R;
      const [x, y] = aeqd(lon, lat);
      const c = Math.floor((x - xL) / xscale);
      const r = Math.floor((yG - y) / yscale);
      tablica[w * SZER + k] = c >= 0 && r >= 0 && c < xsize && r < ysize ? r * xsize + c : -1;
    }
  }
  return tablica;
}

/** Surowe pole IMGW (mm/h, -1 = sucho, -2 = poza zasięgiem) na bajty w naszej siatce. */
export function przerzutujPolske(pole, where) {
  const t = tablicaPrzejscia(where);
  const wynik = new Uint8Array(SZER * WYS);
  for (let i = 0; i < wynik.length; i++) {
    const v = t[i] < 0 ? -2 : pole[t[i]];
    wynik[i] = v === -2 ? BRAK : v <= 0 ? 0 : koduj(v);
  }
  return wynik;
}

// --- Słowacki radar: Mercator, więc wystarczy policzyć proporcje między narożnikami ---
let tablicaSk = null;
function tablicaSlowacji(where) {
  if (tablicaSk) return tablicaSk;
  const { UL_lon, UL_lat, LR_lon, LR_lat, xsize, ysize } = where;
  const xL = mercX(UL_lon), yG = mercY(UL_lat);
  const sx = (mercX(LR_lon) - xL) / xsize, sy = (yG - mercY(LR_lat)) / ysize;
  tablicaSk = new Int32Array(SZER * WYS);
  for (let w = 0; w < WYS; w++) for (let k = 0; k < SZER; k++) {
    const c = Math.floor((X0 + (k + 0.5) * PIKSEL - xL) / sx);
    const r = Math.floor((yG - (Y0 - (w + 0.5) * PIKSEL)) / sy);
    tablicaSk[w * SZER + k] = c > 0 && r > 0 && c < xsize - 1 && r < ysize - 1 ? r * xsize + c : -1;
  }
  return tablicaSk;
}

/** Odbiciowość (dBZ) na opad wzorem Marshalla-Palmera, uśredniona, bo słowackie piksele są drobniejsze. */
export function przerzutujSlowacje(pole, where, gain, offset) {
  const t = tablicaSlowacji(where);
  const mm = Float32Array.from({ length: 256 }, (_, b) => (b === 0 ? 0 : (10 ** ((b * gain + offset) / 10) / 200) ** (1 / 1.6)));
  const szer = where.xsize;
  const wynik = new Uint8Array(SZER * WYS);
  for (let i = 0; i < wynik.length; i++) {
    const s = t[i];
    if (s < 0 || pole[s] === 255) { wynik[i] = BRAK; continue; }
    let suma = 0, ile = 0;
    for (let r = -szer; r <= 0; r += szer) for (let c = -1; c <= 1; c++) {
      const b = pole[s + r + c];
      if (b !== 255) { suma += mm[b]; ile++; }
    }
    const v = suma / ile;
    wynik[i] = v < 0.03 ? 0 : koduj(v);
  }
  return wynik;
}

/** Tyle minut po ostatnim pomiarze ufamy przesuwaniu opadów z radaru. Dalej lepsze są modele. */
export const NAJDALEJ = 90;
