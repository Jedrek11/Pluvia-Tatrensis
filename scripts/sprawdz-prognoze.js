// Sprawdza prognozę "za 1 h" na prawdziwych danych: cofa się w czasie, liczy prognozę
// i porównuje ją z tym, co radar pokazał godzinę później.
// Użycie: npm run sprawdz-prognoze -- [liczba przypadków] [odstęp w godzinach]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { wczytajMape, naZnacznik } from '../src/radar/odczyt.js';
import { poleRuchu, przesuwaj, wPunkcie } from '../src/radar/nowcast.js';
import { SZER, WYS, BRAK, PROG, doPiksela, kmNaPiksel } from '../src/radar/siatka.js';

const ILE = +(process.argv[2] ?? 12);
const CO_H = +(process.argv[3] ?? 5);
const KAT = join(tmpdir(), 'pluvia-radar');
const PL = (z) => `https://danepubliczne.imgw.pl/pl/datastore/getfiledown/Oper/Polrad/Produkty/POLCOMP/COMPO_SRI.comp.sri/${z}0000dBR.sri.h5`;
const SK = (z) => `https://opendata.shmu.sk/meteorology/weather/radar/composite/skcomp/cappi2km/${z.slice(0, 8)}/T_PANV22_C_LZIB_${z}00.hdf`;
await mkdir(KAT, { recursive: true });

async function plik(kraj, adres, z) {
  const plik = `${kraj}-${z}.h5`;
  const sciezka = join(KAT, plik);
  let b;
  try { b = await readFile(sciezka); } catch {
    b = Buffer.from(await (await fetch(adres(z))).arrayBuffer());
    if (b.length < 1000) throw new Error(`brak ${plik}`);
    await writeFile(sciezka, b);
  }
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}
async function mapa(ms) {
  const z = naZnacznik(ms);
  return wczytajMape(await plik('pl', PL, z), await plik('sk', SK, z).catch(() => null));
}

const MIN = 60_000;
const start = Math.floor(Date.now() / (30 * MIN)) * 30 * MIN - 90 * MIN;
const suma = {};
const pudelka = Array.from({ length: 5 }, () => ({ ile: 0, padalo: 0 }));
const dodaj = (nazwa, a, b) => {
  const s = (suma[nazwa] ??= { traf: 0, falsz: 0, brak: 0 });
  for (let i = 0; i < a.length; i++) {
    if (a[i] === BRAK || b[i] === BRAK) continue;
    const p = a[i] >= PROG, q = b[i] >= PROG;
    if (p && q) s.traf++; else if (p) s.falsz++; else if (q) s.brak++;
  }
};

for (let i = 0; i < ILE; i++) {
  const T = start - i * CO_H * 60 * MIN;
  try {
    const [m30, m15, m0, p30, p60] = await Promise.all([-30, -15, 0, 30, 60].map((d) => mapa(T + d * MIN)));
    const t0 = performance.now();
    const pole = poleRuchu([m30, m15, m0]);
    const t1 = performance.now();
    const prog = przesuwaj(m0, pole, 5, 12);
    const t2 = performance.now();
    dodaj('+30 ruch', prog[5], p30); dodaj('+30 bez ruchu', m0, p30);
    dodaj('+60 ruch', prog[11], p60); dodaj('+60 bez ruchu', m0, p60);
    const [zx, zy] = doPiksela(19.949, 49.299);
    for (let y = 40; y < WYS - 40; y += 16) for (let x = 40; x < SZER - 40; x += 16) {
      const w = wPunkcie(prog[11], x, y, 60), f = p60[y * SZER + x];
      if (!w || f === BRAK) continue;
      const k = pudelka[Math.min(4, Math.floor(w.szansa * 5))];
      k.ile++; if (f >= PROG) k.padalo++;
    }
    const mokre = m0.reduce((s, v) => s + (v !== BRAK && v >= PROG), 0);
    let v = [0, 0]; const s = pole.vx.length;
    for (let j = 0; j < s; j++) { v[0] += pole.vx[j] / s; v[1] += pole.vy[j] / s; }
    console.log(new Date(T).toISOString().slice(0, 16), `mokre ${(100 * mokre / m0.length).toFixed(1)}%`,
      `wektory ${pole.ile}`, `ruch ${(Math.hypot(...v) * 60 * kmNaPiksel(51)).toFixed(0)} km/h`,
      `czas ${(t1 - t0).toFixed(0)}+${(t2 - t1).toFixed(0)} ms`, 'Zakopane +60:', wPunkcie(prog[11], zx, zy, 60)?.szansa.toFixed(2));
  } catch (e) { console.log(new Date(T).toISOString().slice(0, 16), e.message); }
}
console.log('\nTrafność (CSI: 1 = idealnie, 0 = wcale)');
for (const [n, s] of Object.entries(suma)) console.log(n.padEnd(15), (s.traf / (s.traf + s.falsz + s.brak)).toFixed(3),
  ` wykryte ${(100 * s.traf / (s.traf + s.brak)).toFixed(0)}%  fałszywe alarmy ${(100 * s.falsz / (s.traf + s.falsz)).toFixed(0)}%`);
console.log('\nSzansa podana dla +60 min -> jak często naprawdę padało');
pudelka.forEach((p, i) => console.log(`${i * 20}-${i * 20 + 20}%`.padEnd(9), p.ile ? `${(100 * p.padalo / p.ile).toFixed(0)}%` : '-', `(${p.ile} punktów)`));
