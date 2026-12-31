// Sprawdza, czy z liczb wychodzi właściwa odpowiedź. Użycie: npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { werdykt, najblizszeStacje, opadZModeli } from '../src/werdykt.js';
import { podziel, rodzajOpadu, rodzajGodziny, ilosc, zWody } from '../src/opad.js';
import { koduj } from '../src/radar/siatka.js';
import { glosy } from '../src/gory.js';
import { przygotuj, odpowiedz, sumaDnia } from '../src/porownanie.js';

const MIN = 60_000;
const teraz = Date.UTC(2026, 11, 29, 18, 30); // 19:30 w Polsce
const zrodlo = (opady, temp = 5) => ({
  nazwa: 'ALADIN',
  godziny: Array.from({ length: 48 }, (_, i) => {
    const opad = opady[i] ?? 0;
    return { ms: teraz - 30 * MIN + i * 60 * MIN, temp, opad, ...podziel(opad, temp < 0 ? opad * 0.7 : 0, temp) };
  }),
});
// szanse: 13 wartości od teraz do +60 min
const sloty = (szanse) => [...Array(12).fill(null), ...szanse.map((s) => ({ punkt: { szansa: s, bajt: s >= 0.45 ? koduj(1) : 0 } }))];
const pyt = (o) => werdykt({ srodek: 12, teraz, zrodlo: zrodlo([]), stacje: null, radarDziala: true, ...o });

test('sucho', () => {
  const w = pyt({ sloty: sloty(Array(13).fill(0)) });
  assert.equal(w.glowne, 'Nie będzie padać');
  assert.match(w.drugie, /Do 20:30 nie powinno padać/);
  assert.match(w.pozniej, /nie powinno padać/);
});
test('zacznie padać za pół godziny', () => {
  const w = pyt({ sloty: sloty([0, 0, 0, 0, 0.1, 0.3, 0.5, 0.7, 0.8, 0.8, 0.8, 0.8, 0.8]) });
  assert.equal(w.glowne, 'Zacznie padać ok. 20:00');
  assert.match(w.drugie, /^Deszcz za jakieś 30 min/);
  assert.equal(w.krotko, 'deszcz ok. 20:00');
  assert.match(w.pozniej, /W prognozie tego nie ma/);
  const z = pyt({ sloty: sloty(Array(13).fill(1)), zrodlo: zrodlo([0.4, 0.4, 1, 0]) });
  assert.match(z.drugie, /co najmniej do 20:30/);
  assert.match(z.pozniej, /Przestanie pewnie ok\. 22:00/);
});
test('pada i przestanie, a przy mrozie to śnieg', () => {
  const w = pyt({ sloty: sloty([1, 1, 0.8, 0.6, 0.3, 0.1, 0, 0, 0, 0, 0, 0, 0]), zrodlo: zrodlo([], -4) });
  assert.equal(w.glowne, 'Pada śnieg');
  assert.match(w.drugie, /przestać ok\. 19:50/);
});
test('stacja widzi opad, którego nie widzi radar', () => {
  const stacje = najblizszeStacje({ lat: 49.2992, lon: 19.9496 }, [
    { nazwa: 'ZAKOPANE', lat: 49.2939, lon: 19.9603, opad: 0.2, pada: true, minuty: 10, opadMs: teraz - 20 * MIN, temp: 4, tempMs: teraz - 50 * MIN },
  ]);
  const w = pyt({ sloty: sloty(Array(13).fill(0)), stacje });
  assert.equal(w.glowne, 'Pada deszcz');
  assert.match(w.drugie, /stacja pogodowa Zakopane/);
});
test('radar nic nie widzi, ale modele dają śnieg', () => {
  const mokry = zrodlo([0.3, 0.2], -6), suchy = zrodlo([], -6);
  const dwa = pyt({ sloty: sloty(Array(13).fill(0)), zrodlo: suchy, zrodla: [mokry, mokry, suchy, suchy, suchy, suchy] });
  assert.equal(dwa.stan, 'moze');
  assert.equal(dwa.glowne, 'Raczej nie będzie padać');
  assert.match(dwa.drugie, /według 2 z 6 prognoz do 20:30 może padać śnieg/);
  const wiekszosc = pyt({ sloty: sloty(Array(13).fill(0)), zrodlo: suchy, zrodla: [mokry, mokry, mokry, mokry, suchy, suchy] });
  assert.equal(wiekszosc.glowne, 'Może padać śnieg');
  const jeden = pyt({ sloty: sloty(Array(13).fill(0)), zrodlo: suchy, zrodla: [mokry, suchy, suchy, suchy, suchy, suchy] });
  assert.equal(jeden.stan, 'sucho');
});
test('bez radaru odpowiada model', () => {
  const w = pyt({ sloty: Array(25).fill(null), radarDziala: false, zrodlo: zrodlo([0, 0.6]) });
  assert.equal(w.glowne, 'Może padać deszcz');
  assert.match(w.drugie, /sama prognoza/);
});
test('model zapowiada opad jutro', () => {
  const w = pyt({ sloty: sloty(Array(13).fill(0)), zrodlo: zrodlo({ 8: 0.5 }) });
  assert.match(w.pozniej, /Deszcz zapowiada się jutro ok\. 03:00/);
});
test('rodzaj opadu', () => {
  assert.equal(rodzajOpadu(-1), 'śnieg');
  assert.equal(rodzajOpadu(1), 'deszcz ze śniegiem');
  assert.equal(rodzajOpadu(6), 'deszcz');
});

const godz = (opad, snieg, temp, kod) => ({ opad, temp, ...podziel(opad, snieg, temp, kod) });
test('deszcz w mm, śnieg w cm', () => {
  assert.equal(ilosc(godz(1.2, 0, 5)), '1,2 mm');
  assert.equal(ilosc(godz(2.5, 1.68, -5)), '1,8 cm'); // resztka „deszczu” na mrozie to zaokrąglenie
  assert.equal(ilosc(godz(0.7, 0.14, 0.6)), '0,5 mm + 0,1 cm');
  assert.equal(ilosc(godz(0, 0, -3)), '');
  assert.equal(zWody(1, 'śnieg', '/h'), 'ok. 0,7 cm/h');
  assert.equal(zWody(1, 'deszcz', '/h'), '1 mm/h');
});
test('rodzaj opadu według modelu', () => {
  assert.equal(rodzajGodziny(godz(1, 0.7, -2)), 'śnieg');
  assert.equal(rodzajGodziny(godz(0.7, 0.14, 0.6)), 'deszcz ze śniegiem');
  assert.equal(rodzajGodziny(godz(0.1, 0, -7, 51)), 'śnieg'); // ślad: zaokrąglenie ukryło śnieg
  assert.equal(rodzajGodziny(godz(0.4, 0, -3, 66)), 'marznący deszcz');
  assert.equal(rodzajGodziny({ temp: -3, opad: 0 }), 'śnieg');
});
test('stacja na mrozie podaje śnieg w cm', () => {
  const stacje = najblizszeStacje({ lat: 49.2992, lon: 19.9496 }, [
    { nazwa: 'ZAKOPANE', lat: 49.2939, lon: 19.9603, opad: 1, pada: true, minuty: 10, opadMs: teraz, temp: -4, tempMs: teraz },
  ]);
  const w = pyt({ sloty: sloty(Array(13).fill(0)), stacje, zrodlo: zrodlo([], -4) });
  assert.match(w.stacja, /padał śnieg, ok\. 0,7 cm w 10 min/);
});

const model = (nazwa, opady, temp, ile = 200) => ({
  nazwa,
  godziny: Array.from({ length: ile }, (_, i) => {
    const opad = opady[i] ?? 0;
    return { ms: teraz - 30 * MIN + (i - 24) * 60 * MIN, temp, opad, ...podziel(opad, temp < 0 ? opad * 0.7 : 0, temp), dzien: true, kod: 3 };
  }),
});
test('porównanie: oś to 5 pełnych dni od północy', () => {
  const d = przygotuj([model('A', {}, 3)], teraz);
  assert.equal(d.dni.length, 5);
  assert.equal(d.godziny.length, 120);
  assert.equal(d.teraz, 19); // 19:30 w Polsce
  const zmianaCzasu = przygotuj([model('A', {}, 3)], Date.UTC(2026, 9, 24, 10)); // w tę noc cofamy zegarki
  assert.equal(zmianaCzasu.godziny.length, 121);
});
test('porównanie: zgoda modeli i odpowiedź', () => {
  const d = przygotuj([model('A', { 24: 1 }, -2), model('B', { 24: 2 }, -4), model('C', {}, 1), model('D', { 24: 0.2 }, 1)], teraz);
  const w = odpowiedz(d, d.teraz);
  assert.equal(w.glowne, 'Śnieg');
  assert.equal(w.drugie, 'Tak mówi 3 z 4 prognoz. Najwięcej B: 1,4 cm w godzinę.');
  assert.equal(w.temp, '−4° do 1°');
  assert.equal(odpowiedz(d, d.teraz + 1).drugie, 'Żadna z 4 prognoz nie zapowiada deszczu ani śniegu.');
});
test('porównanie: niepełny dzień nie udaje suchego', () => {
  const d = przygotuj([model('A', {}, 3, 60)], teraz); // kończy się pojutrze rano
  assert.ok(sumaDnia(d.rzedy[0], d.dni[1]));
  assert.equal(sumaDnia(d.rzedy[0], d.dni[2]), null);
});
test('opad z modeli tylko przy zgodzie większości', () => {
  assert.deepEqual(glosy([0.4, 0.2, 0.3, 0]), { udzial: 0.75, mm: 0.25 });
  assert.equal(glosy([1, 1, 1, null, undefined]).udzial, 0); // za mało głosów
  const mokry = zrodlo([0.3], -5), suchy = zrodlo([], -5);
  assert.equal(opadZModeli([mokry, mokry, mokry, mokry, suchy, suchy], teraz), 0.3);
  assert.equal(opadZModeli([mokry, mokry, mokry, suchy, suchy, suchy], teraz), 0);
});

test('stary pomiar ze stacji nie udaje bieżącego', () => {
  const cel = { lat: 49.2992, lon: 19.9496 }, s = { nazwa: 'ZAKOPANE', lat: 49.2939, lon: 19.9603, opad: 0, pada: false, minuty: 10, opadMs: teraz, temp: 2, tempMs: teraz, porywy: 16, porywyMs: teraz };
  assert.equal(najblizszeStacje(cel, [s], teraz + 60 * MIN).opad.nazwa, 'ZAKOPANE');
  assert.deepEqual(najblizszeStacje(cel, [s], teraz + 180 * MIN), { opad: null, temp: null, wiatr: null });
});
