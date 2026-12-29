// Radar mierzy tylko ilość wody. O tym, czy to śnieg, decyduje temperatura przy ziemi:
// rzadka siatka z modelu ICON-EU sprowadzona do poziomu morza i przeliczona na wysokość terenu.
import { SZER, WYS, doPiksela } from './radar/siatka.js';
import { rodzajOpadu } from './opad.js';
import { MIN } from './pomoc.js';

const GODZ = 60 * MIN;
const SPADEK = 0.0065; // °C na metr wysokości
const LON = Array.from({ length: 14 }, (_, i) => 12.6 + i);
const LAT = Array.from({ length: 9 }, (_, i) => 47.6 + i);
const SCHOWEK = 'pluvia-temperatura';

let wysokosci = null; // bajt = 12 m, w siatce radaru
let pole = null; // {czasy: [ms], t0: [[°C na poziomie morza]]}

async function wczytajWysokosci() {
  const o = await fetch('/wysokosci.bin');
  if (!o.ok) throw new Error(`wysokości ${o.status}`);
  const b = new Uint8Array(await new Response(o.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  if (b.length !== SZER * WYS) throw new Error('wysokości: zły rozmiar');
  for (let i = 1; i < b.length; i++) if (i % SZER) b[i] += b[i - 1];
  wysokosci = b;
}

async function wczytajPole() {
  const teraz = Date.now();
  try {
    const p = JSON.parse(localStorage.getItem(SCHOWEK));
    if (p && teraz - p.pobrane < 3 * GODZ) { pole = p; return; } // darmowy limit zapytań jest dzienny
  } catch { /* zepsuty schowek: pobieramy od nowa */ }
  const punkty = LAT.flatMap((lat) => LON.map((lon) => [lat, lon]));
  const q = new URLSearchParams({
    latitude: punkty.map((p) => p[0].toFixed(1)).join(), longitude: punkty.map((p) => p[1].toFixed(1)).join(),
    hourly: 'temperature_2m', models: 'icon_eu', timeformat: 'unixtime', past_hours: 2, forecast_hours: 7,
  });
  const o = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
  if (!o.ok) throw new Error(`temperatura ${o.status}`);
  const d = await o.json();
  const czasy = d[0].hourly.time.map((t) => t * 1000);
  const t0 = czasy.map((_, g) => d.map((p) => Math.round((p.hourly.temperature_2m[g] + SPADEK * p.elevation) * 10) / 10));
  if (t0.flat().some((v) => !Number.isFinite(v))) throw new Error('temperatura: luki w danych');
  pole = { pobrane: teraz, czasy, t0 };
  try { localStorage.setItem(SCHOWEK, JSON.stringify(pole)); } catch { /* bez schowka też działa */ }
}

/** Po tym umiemy już odróżnić śnieg od deszczu. Oddaje wysokości terenu, bo przydają się też w gory.js. */
export async function przygotujSnieg() {
  await Promise.all([wysokosci ? null : wczytajWysokosci(), wczytajPole()]);
  return wysokosci;
}

const wezly = (v, od, ile) => { const x = Math.max(0, Math.min(ile - 1.001, v - od)); return [Math.floor(x), x % 1]; };
const [K0, W0] = doPiksela(LON[0], LAT[0]);
const NA_STOPIEN = doPiksela(LON[1], LAT[0])[0] - K0;
// Szerokość geograficzna wierszy siatki, policzona raz.
const SZEROKOSC = (() => {
  const t = new Float32Array(WYS);
  let lat = LAT[0];
  for (let w = Math.min(WYS - 1, Math.floor(W0)); w >= 0; w--) {
    while (doPiksela(LON[0], lat)[1] > w) lat += 0.01;
    t[w] = lat;
  }
  for (let w = Math.floor(W0) + 1; w < WYS; w++) t[w] = LAT[0];
  return t;
})();

/** Funkcja (kolumna, wiersz) → rodzaj opadu dla danej chwili albo null, gdy brakuje danych. */
export function rodzajNaMapie(ms) {
  if (!wysokosci || !pole || ms < pole.czasy[0] - GODZ || ms > pole.czasy.at(-1) + GODZ) return null;
  const [g, fg] = wezly((ms - pole.czasy[0]) / GODZ, 0, pole.czasy.length);
  const a = pole.t0[g], b = pole.t0[g + 1];
  const n = LON.length;
  const t = (i) => a[i] + (b[i] - a[i]) * fg;
  return (k, w) => {
    const [x, fx] = wezly((k - K0) / NA_STOPIEN, 0, n);
    const [y, fy] = wezly(SZEROKOSC[w], LAT[0], LAT.length);
    const i = y * n + x;
    const t0 = (t(i) * (1 - fx) + t(i + 1) * fx) * (1 - fy) + (t(i + n) * (1 - fx) + t(i + n + 1) * fx) * fy;
    return rodzajOpadu(t0 - SPADEK * wysokosci[w * SZER + k] * 12);
  };
}

/** Latem, gdy nawet na szczytach jest za ciepło, nie ma po co tłumaczyć płatków w legendzie. */
export const sniegMozliwy = () => Boolean(pole?.t0.some((g) => g.some((v) => v - SPADEK * 2500 < 2)));
