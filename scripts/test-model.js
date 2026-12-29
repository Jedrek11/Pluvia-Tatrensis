import test from 'node:test';
import assert from 'node:assert/strict';
import { doSiatki, OCZKO, OCZKO_Y, K0, W0, SZER_A, WYS_A, SZER_W, WYS_W } from '../src/model/aladin.js';
import { opad, temp, wiatr, suma, SZER_S, CO_ILE } from '../src/model/pola.js';
import { SZER, WYS, doPiksela, pikselDoLonLat, koduj } from '../src/radar/siatka.js';

const piksel = (lon, lat) => { const [k, w] = doPiksela(lon, lat).map(Math.round); return w * SZER + k; };
const oczko = (lon, lat) => { const [k, w] = doSiatki(lon, lat).map(Math.round); return (w - W0) * SZER_A + k - K0; };

test('siatka ALADIN ma oczko 2325 m, a wycinek mieści całą mapę', () => {
  assert.ok(Math.abs(OCZKO - 2325) < 0.01 && Math.abs(OCZKO_Y - 2325) < 0.01);
  for (const [k, w] of [[0, 0], [SZER - 1, 0], [0, WYS - 1], [SZER - 1, WYS - 1], [SZER >> 1, 0], [SZER >> 1, WYS - 1]]) {
    const [x, y] = doSiatki(...pikselDoLonLat(k, w));
    assert.ok(x >= K0 && x < K0 + SZER_A - 1 && y >= W0 && y < W0 + WYS_A - 1, `${k},${w}`);
  }
});

test('piksel mapy i współrzędne przechodzą w obie strony', () => {
  const [lon, lat] = pikselDoLonLat(...doPiksela(19.95, 49.3));
  assert.ok(Math.abs(lon - 19.95) < 1e-6 && Math.abs(lat - 49.3) < 1e-6);
});

test('opad trafia we właściwe miejsce i zachowuje rodzaj', () => {
  const s = new Uint8Array(2 * SZER_A * WYS_A), n = oczko(19.95, 49.3);
  for (const d of [0, 1, -1]) for (const r of [0, SZER_A, -SZER_A]) { s[n + d + r] = koduj(2); s[SZER_A * WYS_A + n + d + r] = 2; }
  const w = opad(s);
  assert.equal(w.mapa[piksel(19.95, 49.3)], koduj(2));
  assert.equal(w.rodzaj[piksel(19.95, 49.3)], 2);
  assert.equal(w.mapa[piksel(21, 52.2)], 0);
});

test('temperatura spada z wysokością prawdziwych gór, a nie tych z modelu', () => {
  const s = new Uint8Array(SZER_A * WYS_A).fill((0 + 50) * 2.5); // wszędzie 0° na wysokości 1000 m w modelu
  const wys = new Uint8Array(SZER_A * WYS_A).fill(101), teren = new Uint8Array(SZER * WYS).fill(Math.round(1000 / 12));
  const i = piksel(20.09, 49.18);
  teren[i] = 200; // 2400 m
  const w = temp(s, wys, teren).temp;
  assert.ok(Math.abs(w[piksel(21, 52.2)]) <= 1);
  assert.ok(Math.abs(w[i] / 10 + 1400 * 0.0065) < 0.15);
});

test('wiatr wieje tam, dokąd trzeba', () => {
  const ile = SZER_A * WYS_A, s = new Uint8Array(ile + 2 * SZER_W * WYS_W).fill(128);
  s.fill(90, 0, ile); // porywy 30 m/s
  s.fill(128 + 40, ile, ile + SZER_W * WYS_W); // 20 m/s na wschód
  const w = wiatr(s), [k, r] = doPiksela(19.95, 49.3);
  const j = Math.round(r / CO_ILE) * SZER_S + Math.round(k / CO_ILE);
  assert.equal(w.porywy[piksel(19.95, 49.3)], 90);
  assert.equal(w.u[j], 20);
  assert.equal(w.v[j], 0);
});

test('suma dodaje godziny i dzieli wodę na deszcz i śnieg', () => {
  const godzina = (mm, rodzaj) => { const s = new Uint8Array(2 * SZER_A * WYS_A); s.fill(koduj(mm), 0, SZER_A * WYS_A); s.fill(rodzaj, SZER_A * WYS_A); return s; };
  const i = piksel(19.95, 49.3), w = suma([godzina(2, 2), godzina(1, 0), godzina(1, 1), godzina(0.05, 0)]);
  assert.ok(Math.abs(w.mm[i] - 40) <= 1, `${w.mm[i]}`); // mżawka poniżej 0,1 mm się nie liczy
  assert.ok(Math.abs(w.cm[i] - 2.5 * 7) <= 1, `${w.cm[i]}`);
  assert.equal(suma([]).mm[i], 0);
});
