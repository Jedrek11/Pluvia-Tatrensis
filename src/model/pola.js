// Przekłada pola modelu ALADIN na siatkę naszej mapy. Bez sieci i bez strony, więc łatwo to sprawdzić osobno.
import { SZER, WYS, PROG, dekoduj, pikselDoLonLat } from '../radar/siatka.js';
import { CM_NA_MM } from '../opad.js';
import { K0, W0, SZER_A, WYS_A, SZER_W, WYS_W, doSiatki } from './aladin.js';

const ILE_A = SZER_A * WYS_A;
export const SPADEK = 0.0065; // °C na metr wysokości
/** Siatka wiatru do rysowania smug: co czwarty piksel mapy. */
export const CO_ILE = 4;
export const SZER_S = Math.ceil(SZER / CO_ILE), WYS_S = Math.ceil(WYS / CO_ILE);

let przejscie = null; // dla każdego piksela mapy: oczko modelu i położenie między sąsiednimi oczkami
function tablica() {
  if (przejscie) return przejscie;
  const nr = new Int32Array(SZER * WYS), fx = new Float32Array(SZER * WYS), fy = new Float32Array(SZER * WYS);
  for (let w = 0, i = 0; w < WYS; w++) for (let k = 0; k < SZER; k++, i++) {
    const [x, y] = doSiatki(...pikselDoLonLat(k, w));
    const c = Math.max(0, Math.min(SZER_A - 1.001, x - K0)), r = Math.max(0, Math.min(WYS_A - 1.001, y - W0));
    nr[i] = Math.floor(r) * SZER_A + Math.floor(c);
    fx[i] = c % 1; fy[i] = r % 1;
  }
  return (przejscie = { nr, fx, fy });
}

function wygladz(pole, i, { nr, fx, fy }) {
  const n = nr[i], x = fx[i], y = fy[i];
  return (pole[n] * (1 - x) + pole[n + 1] * x) * (1 - y) + (pole[n + SZER_A] * (1 - x) + pole[n + SZER_A + 1] * x) * y;
}

/** Opad: bajt natężenia jak w radarze i osobno rodzaj (0 deszcz, 1 mieszany, 2 śnieg). */
export function opad(surowe) {
  const t = tablica(), ile = SZER * WYS;
  const mapa = new Uint8Array(ile), rodzaj = new Uint8Array(ile);
  for (let i = 0; i < ile; i++) {
    const n = t.nr[i];
    if (!(surowe[n] | surowe[n + 1] | surowe[n + SZER_A] | surowe[n + SZER_A + 1])) continue;
    mapa[i] = wygladz(surowe, i, t);
    // Rodzaj bierzemy z najmokrzejszego sąsiada, bo suche oczka nic o nim nie mówią.
    let m = n;
    for (const s of [n + 1, n + SZER_A, n + SZER_A + 1]) if (surowe[s] > surowe[m]) m = s;
    rodzaj[i] = surowe[ILE_A + m];
  }
  return { mapa, rodzaj };
}

const MM = Float32Array.from({ length: 256 }, (_, b) => (b >= PROG && b < 255 ? dekoduj(b) : 0));
/** Suma z kolejnych godzin: dziesiąte mm wody i osobno dziesiąte cm śniegu. Deszcz ze śniegiem dzielimy po połowie. */
export function suma(godziny) {
  const t = tablica(), woda = new Float32Array(ILE_A), snieg = new Float32Array(ILE_A);
  for (const s of godziny) for (let i = 0; i < ILE_A; i++) {
    const mm = MM[s[i]];
    if (!mm) continue;
    woda[i] += mm;
    snieg[i] += (mm * s[ILE_A + i]) / 2; // rodzaj: 0 deszcz, 1 mieszany, 2 śnieg
  }
  const mm = new Uint16Array(SZER * WYS), cm = new Uint16Array(SZER * WYS);
  for (let i = 0; i < mm.length; i++) { mm[i] = wygladz(woda, i, t) * 10 + 0.5; cm[i] = wygladz(snieg, i, t) * CM_NA_MM * 10 + 0.5; }
  return { mm, cm };
}

/** Temperatura w dziesiątych stopnia, przeliczona z gór wygładzonych przez model na prawdziwą wysokość terenu. */
export function temp(surowe, wysModelu, teren) {
  const t = tablica(), poziomMorza = new Float32Array(ILE_A), wynik = new Int16Array(SZER * WYS);
  for (let i = 0; i < ILE_A; i++) poziomMorza[i] = surowe[i] / 2.5 - 50 + SPADEK * (wysModelu[i] * 10 - 10);
  for (let i = 0; i < wynik.length; i++) wynik[i] = Math.round((wygladz(poziomMorza, i, t) - SPADEK * teren[i] * 12) * 10);
  return { temp: wynik };
}

/** Porywy (bajt = 1/3 m/s) na całej mapie oraz rzadsza siatka kierunku i siły wiatru w m/s. */
export function wiatr(surowe) {
  const t = tablica(), porywy = new Uint8Array(SZER * WYS);
  for (let i = 0; i < porywy.length; i++) porywy[i] = wygladz(surowe, i, t) + 0.5;
  const u = new Float32Array(SZER_S * WYS_S), v = new Float32Array(SZER_S * WYS_S), ile = SZER_W * WYS_W;
  for (let w = 0, j = 0; w < WYS_S; w++) for (let k = 0; k < SZER_S; k++, j++) {
    const n = t.nr[Math.min(WYS - 1, w * CO_ILE) * SZER + Math.min(SZER - 1, k * CO_ILE)];
    const m = ILE_A + (Math.floor(n / SZER_A) >> 1) * SZER_W + ((n % SZER_A) >> 1);
    u[j] = (surowe[m] - 128) / 2; v[j] = (surowe[m + ile] - 128) / 2;
  }
  return { porywy, u, v };
}

export function chmury(surowe) {
  const t = tablica(), wynik = new Uint8Array(SZER * WYS);
  for (let i = 0; i < wynik.length; i++) wynik[i] = wygladz(surowe, i, t);
  return { chmury: wynik };
}

/** Wysokości terenu w siatce mapy (bajt = 12 m), zapisane jako różnice między sąsiadami. */
export function odkodujWysokosci(b) {
  if (b.length !== SZER * WYS) throw new Error('wysokości: zły rozmiar');
  for (let i = 1; i < b.length; i++) if (i % SZER) b[i] += b[i - 1];
  return b;
}
