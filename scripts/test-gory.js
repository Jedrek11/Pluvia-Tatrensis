import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { gory, policz } from '../worker/gory.js';
import { WEZLY } from '../src/gory.js';
import { ZRODLA } from '../src/zrodla.js';

const MIN = 60_000, GODZ = 60 * MIN, TERAZ = Date.UTC(2026, 11, 29, 12);
/** Odpowiedź Open-Meteo: w każdym punkcie co godzinę o 0,1 mm więcej, zgodnie we wszystkich modelach. */
const odpowiedz = (ile = WEZLY.length) => Array.from({ length: ile }, () => ({ hourly: {
  time: Array.from({ length: 15 }, (_, i) => (Date.now() - 2 * GODZ + i * GODZ) / 1000),
  ...Object.fromEntries(ZRODLA.map((z) => [`precipitation_${z.id}`, Array.from({ length: 15 }, (_, i) => i / 10)])),
} }));

/** Serwer na niby: własny zegar, własna pamięć i licznik zapytań. */
function scena(t, odpowiada = () => Response.json(odpowiedz())) {
  const pamiec = new Map(), stan = { zapytania: 0, odpowiada };
  mock.timers.enable({ apis: ['Date'], now: TERAZ });
  globalThis.caches = { default: {
    match: async (k) => { const w = pamiec.get(k); return w && Date.now() < w.doKiedy ? new Response(w.tresc) : undefined; },
    put: async (k, o) => { pamiec.set(k, { tresc: await o.text(), doKiedy: Date.now() + 1000 * o.headers.get('cache-control').match(/\d+/)[0] }); },
  } };
  mock.method(globalThis, 'fetch', async () => { stan.zapytania++; return stan.odpowiada(); });
  mock.method(console, 'error', () => {});
  t.after(() => { mock.timers.reset(); mock.restoreAll(); delete globalThis.caches; });
  return stan;
}
const pytaj = () => gory({ waitUntil() {} });

test('godzina 12:00 to opad między 12:00 a 13:00', () => {
  const d = policz(odpowiedz(), 1);
  assert.equal(d.czasy.length, 14);
  assert.deepEqual([d.udzial[0][0], d.mm[0][0], d.mm[2][299]], [1, 0.1, 0.3]);
  assert.throws(() => policz(odpowiedz(10), 1), /10 punktów/);
});

test('wiele urządzeń naraz i przez 3 godziny to jedno zapytanie', async (t) => {
  const s = scena(t);
  const razem = await Promise.all([pytaj(), pytaj(), pytaj()]);
  assert.ok(razem.every((d) => d.pobrane === TERAZ));
  mock.timers.tick(3 * GODZ - 1);
  await pytaj();
  assert.equal(s.zapytania, 1);
  mock.timers.tick(1);
  assert.equal((await pytaj()).pobrane, TERAZ + 3 * GODZ);
  assert.equal(s.zapytania, 2);
});

test('po wyczerpaniu limitu zostaje stara kopia, a próbujemy co 15 minut', async (t) => {
  const s = scena(t);
  await pytaj();
  s.odpowiada = () => new Response('{"error":true}', { status: 429 });
  mock.timers.tick(4 * GODZ);
  for (let i = 0; i < 5; i++) assert.equal((await pytaj()).pobrane, TERAZ);
  assert.equal(s.zapytania, 2);
  mock.timers.tick(15 * MIN);
  await pytaj();
  assert.equal(s.zapytania, 3);
  mock.timers.tick(8 * GODZ); // kopia ma już ponad 12 godzin
  assert.equal(await pytaj(), null);
  s.odpowiada = () => Response.json(odpowiedz());
  mock.timers.tick(15 * MIN);
  assert.equal((await pytaj()).pobrane, Date.now());
});

test('bez kopii i bez limitu nie ma danych, ale strona dostaje odpowiedź', async (t) => {
  const s = scena(t, () => { throw new TypeError('brak sieci'); });
  assert.equal(await pytaj(), null);
  assert.equal(await pytaj(), null);
  assert.equal(s.zapytania, 1);
});
