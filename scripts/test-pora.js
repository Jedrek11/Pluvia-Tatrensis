import test from 'node:test';
import assert from 'node:assert/strict';
import { ocen, powody, pory, opisPory, alarmyDla, ZLE, SREDNIO, DOBRZE } from '../src/pora.js';

const G = 3_600_000, TERAZ = Date.UTC(2026, 11, 29, 20); // 21:00 w Zakopanem
const g = (x = {}) => ({ opad: 0, deszcz: 0, snieg: 0, temp: -2, kod: 3, porywy: 20, odczuwalna: -6, widzialnosc: 20000, izoterma: 1400, ...x });
const cel = { lat: 49.2317, lon: 19.9817, wysokosc: 1800 };
const alarm = (x = {}) => ({ nazwa: 'Silny wiatr w górach', typ: 1, stopien: 1, wiatr: [110, 135], od: TERAZ, do: TERAZ + 100 * G, obok: true, ...x });

test('spokojna godzina jest dobra, a śnieg, wichura i burza ją psują', () => {
  assert.equal(ocen([g(), g(), g()]).ocena, DOBRZE);
  assert.equal(ocen([g({ opad: 1, snieg: 0.7 }), g({ opad: 1, snieg: 0.7 }), g()]).ocena, ZLE);
  assert.equal(ocen([g({ opad: 0.2, snieg: 0.1 }), g({ opad: 0.2, snieg: 0.1 }), g()]).ocena, SREDNIO);
  assert.equal(ocen([g({ porywy: 70 }), g({ porywy: 65 }), g()]).ocena, ZLE);
  assert.equal(ocen([g({ kod: 95 }), g({ kod: 95 }), g()]).ocena, ZLE);
  assert.equal(ocen([g({ kod: 95 }), g(), g()]).ocena, SREDNIO);
});

test('jeden odstający model nie przesądza o wietrze, ale przy dwóch wygrywa ostrożność', () => {
  assert.equal(ocen([g({ porywy: 70 }), g(), g()]).ocena, DOBRZE);
  assert.equal(ocen([g({ porywy: 70 }), g()]).ocena, ZLE);
});

test('oficjalne ostrzeżenie wygrywa ze spokojnymi modelami, ale tylko w górach', () => {
  assert.equal(ocen([g(), g()], [alarm()]).ocena, ZLE);
  assert.equal(alarmyDla([alarm()], 1800).length, 1);
  assert.equal(alarmyDla([alarm()], 820).length, 0);
  assert.equal(alarmyDla([alarm({ nazwa: 'Silny wiatr', obok: false })], 820).length, 1);
  assert.deepEqual(powody([ocen([g({ porywy: 80 }), g({ porywy: 80 })], [alarm()])]), ['ostrzeżenie: silny wiatr w górach do 135 km/h']);
});

const zrodla = (fn) => [1, 2, 3].map(() => ({ godziny: Array.from({ length: 100 }, (_, i) => ({ ms: TERAZ + i * G, ...fn(new Date(TERAZ + (i + 1) * G).getUTCHours(), i) })) }));

test('liczą się tylko godziny za dnia, a okno kończy się, gdy zaczyna padać', () => {
  const dni = pory(zrodla((h) => (h >= 12 ? g({ opad: 1, snieg: 0.7 }) : g())), cel, [], TERAZ);
  assert.equal(dni.length, 3);
  assert.equal(dni[0].d, '2026-12-30');
  assert.equal(dni[0].stan, DOBRZE);
  const o = opisPory(dni[0]);
  assert.equal(o.glowne, 'najlepiej 08:00–12:00');
  assert.equal(o.reszta, 'potem śnieg');
});

test('gdy cały dzień jest zły, mówimy dlaczego', () => {
  const [d] = pory(zrodla(() => g({ porywy: 85 })), cel, [], TERAZ);
  assert.deepEqual(opisPory(d), { glowne: 'lepiej odpuścić', reszta: 'porywy do 85 km/h' });
  assert.equal(opisPory(pory(zrodla(() => g()), cel, [], TERAZ)[0]).glowne, 'dobrze przez cały dzień');
});

test('wichura po zmroku psuje zdanie o pięknym dniu, ale nie ocenę dnia', () => {
  const [d] = pory(zrodla((h) => g({ porywy: h >= 18 ? 95 : 20 })), cel, [], TERAZ);
  assert.equal(d.stan, DOBRZE);
  assert.deepEqual(opisPory(d), { glowne: 'dobrze przez cały dzień', reszta: 'po zmroku porywy do 95 km/h' });
});

test('w środku dnia mówimy o czasie do zmroku, a nie o całym dniu', () => {
  const poludnie = Date.UTC(2026, 11, 30, 11), z = [1, 2].map(() => ({ godziny: Array.from({ length: 60 }, (_, i) => ({ ms: poludnie + i * G, ...g() })) }));
  const dni = pory(z, cel, [], poludnie);
  assert.equal(opisPory(dni[0]).glowne, 'dobrze do zmroku');
  assert.equal(opisPory(dni[1]).glowne, 'dobrze przez cały dzień');
});
