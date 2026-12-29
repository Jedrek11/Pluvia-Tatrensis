// Porównuje mapy z rzeczywistością: wiatr z API modelu, a temperaturę z pomiarami na stacjach.
// Wymaga działającej strony: npm run dev, a potem npm run sprawdz-mapy.
import { inflateSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import * as pola from '../src/model/pola.js';
import { doPiksela, SZER } from '../src/radar/siatka.js';

const B = process.argv[2] ?? 'http://localhost:5173';
const bin = async (a) => { const o = await fetch(B + a); if (!o.ok) throw new Error(a + o.status); const b = Buffer.from(await o.arrayBuffer()); try { return new Uint8Array(inflateSync(b)); } catch { return new Uint8Array(b); } };
const { przebieg } = await (await fetch(B + '/api/model')).json();
const G = 3600e3, teraz = Math.floor(Date.now() / G) * G, zn = (ms) => new Date(ms).toISOString().slice(0, 13).replace(/\D/g, '');
const px = (lon, lat) => doPiksela(lon, lat).map(Math.round);
// wiatr
const miejsca = [['Zakopane', 49.2992, 19.9496], ['Kraków', 50.06, 19.94], ['Gdańsk', 54.35, 18.65], ['Poprad', 49.06, 20.3], ['Wrocław', 51.11, 17.03], ['Koszyce', 48.72, 21.26]];
for (const d of [12, 40]) {
  const ms = teraz + d * G, w = pola.wiatr(await bin(`/api/model/${przebieg}/wiatr/${zn(ms)}`));
  const q = new URLSearchParams({ latitude: miejsca.map((m) => m[1]).join(), longitude: miejsca.map((m) => m[2]).join(), hourly: 'wind_speed_10m,wind_direction_10m,wind_gusts_10m', wind_speed_unit: 'ms', models: 'chmi_aladin_central_europe_2km', timeformat: 'unixtime', forecast_days: 4 });
  const api = await (await fetch('https://api.open-meteo.com/v1/forecast?' + q)).json();
  miejsca.forEach(([n, lat, lon], i) => {
    const [k, r] = px(lon, lat), j = Math.round(r / pola.CO_ILE) * pola.SZER_S + Math.round(k / pola.CO_ILE);
    const u = w.u[j], v = w.v[j], kier = (Math.atan2(-u, -v) * 180 / Math.PI + 360) % 360;
    const h = api[i].hourly, t = h.time.indexOf(ms / 1000);
    console.log(`+${d}h`, n.padEnd(9), 'mapa', Math.hypot(u, v).toFixed(1), Math.round(kier) + '°', 'porywy', (w.porywy[r * SZER + k] / 3).toFixed(1), '| API', h.wind_speed_10m[t], h.wind_direction_10m[t] + '°', h.wind_gusts_10m[t]);
  });
}
// temperatura kontra stacje
const teren = pola.odkodujWysokosci(new Uint8Array(inflateSync(readFileSync(new URL('../public/wysokosci.bin', import.meta.url)))));
const t = pola.temp(await bin(`/api/model/${przebieg}/temp/${zn(teraz)}`), await bin('/api/model/wysokosci'), teren).temp;
const st = (await (await fetch(B + '/api/stacje')).json()).filter((s) => s.temp != null && s.lat);
const r = st.map((s) => { const [k, w] = px(s.lon, s.lat), i = w * SZER + k; return { n: s.nazwa, h: teren[i] * 12, s: s.temp, m: t[i] / 10, d: t[i] / 10 - s.temp }; }).filter((x) => Number.isFinite(x.d));
const sr = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
for (const [op, f] of [['wszystkie', () => true], ['do 700 m', (x) => x.h < 700], ['700+ m', (x) => x.h >= 700]]) { const z = r.filter(f); console.log(op, z.length, 'średni błąd', sr(z.map((x) => x.d)), 'średnia odchyłka', sr(z.map((x) => Math.abs(x.d)))); }
console.log(r.filter((x) => x.h >= 900).map((x) => `${x.n} ~${x.h} m: stacja ${x.s}, mapa ${x.m}`).join('\n'));
console.log('największe różnice:', r.sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 6).map((x) => `${x.n} (~${x.h} m) ${x.s} / ${x.m}`).join('; '));
