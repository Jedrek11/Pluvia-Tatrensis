import test from 'node:test';
import assert from 'node:assert/strict';
import { uprosc } from '../worker/ostrzezenia.js';
import { pasuje, wybierz, pewnosc } from '../src/ostrzezenia.js';
import { slonce } from '../src/slonce.js';
import { zTopr, zHzs, zPolskiego } from '../worker/lawiny.js';

const GODZ = 3_600_000, TERAZ = Date.UTC(2026, 11, 29, 19);
const alert = ({ kod = 'PL1217', obszar = 'powiat tatrzański', poziom = '3; orange; Severe', typ = '1; Wind', od = 0, ile = 10, msgType = 'Alert', opis = 'Wiatr do 100 km/h', jezyk = 'pl-PL', event = 'Silny wiatr' } = {}) => ({
  alert: { msgType, info: [{
    language: jezyk, event, description: opis,
    onset: new Date(TERAZ + od * GODZ).toISOString(), expires: new Date(TERAZ + (od + ile) * GODZ).toISOString(),
    parameter: [{ valueName: 'awareness_level', value: poziom }, { valueName: 'awareness_type', value: typ }],
    area: [{ areaDesc: obszar, geocode: [{ valueName: 'EMMA_ID', value: kod }] }],
  }] },
});

test('z komunikatu zostają stopień, powiat i prędkość wiatru', () => {
  const [o] = uprosc('PL', [alert()], TERAZ);
  assert.deepEqual([o.kod, o.obszar, o.nazwa, o.stopien, o.wiatr], ['PL1217', 'tatrzański', 'Silny wiatr', 2, [100]]);
});

test('odwołane, minione, zielone i morskie ostrzeżenia odpadają', () => {
  const zle = [alert({ msgType: 'Cancel' }), alert({ od: -20 }), alert({ poziom: '1; green; Minor' }), alert({ kod: 'PL801' })];
  assert.equal(uprosc('PL', zle, TERAZ).length, 0);
});

test('powiat rozpoznajemy po nazwie, a w Polsce też po województwie', () => {
  const o = { kod: 'PL1217', obszar: 'tatrzański' };
  assert.ok(pasuje(o, { kraj: 'PL', woj: '12', nazwa: 'Tatrzański' }));
  assert.ok(!pasuje(o, { kraj: 'PL', woj: '24', nazwa: 'tatrzański' }));
  assert.ok(!pasuje(o, { kraj: 'SK', nazwa: 'tatrzański' }));
  assert.ok(!pasuje(o, null));
});

test('w Tatrach widać też ostrzeżenia zza grani, po jednym na rodzaj i porę', () => {
  const lista = [
    ...uprosc('PL', [alert()], TERAZ),
    ...uprosc('SK', [alert({ kod: 'SK706', obszar: 'Poprad', jezyk: 'sk' }), alert({ kod: 'SK505', obszar: 'Liptovský Mikuláš', jezyk: 'sk', poziom: '2; yellow; Moderate' })], TERAZ),
  ];
  const zakopane = { kraj: 'PL', woj: '12', nazwa: 'tatrzański', tatry: true };
  assert.deepEqual(wybierz(lista, zakopane, TERAZ).map((o) => [o.kod, o.obok]), [['PL1217', false], ['SK706', true]]);
  assert.equal(wybierz(lista, { ...zakopane, tatry: false }, TERAZ).length, 1);
  assert.equal(wybierz(lista, null, TERAZ).length, 0);
});

// Wzorzec: api.sunrise-sunset.org dla tych samych dni i miejsca.
test('słońce w Zakopanem wschodzi i zachodzi o właściwej porze', () => {
  const blisko = (ms, ...utc) => assert.ok(Math.abs(ms - Date.UTC(...utc)) < 2.5 * 60_000, new Date(ms).toISOString());
  const zima = slonce(Date.UTC(2026, 11, 29, 19), 49.2992, 19.9496);
  blisko(zima.wschod, 2026, 11, 29, 6, 35); blisko(zima.zachod, 2026, 11, 29, 14, 49);
  const lato = slonce(Date.UTC(2026, 5, 21, 10), 49.2992, 19.9496);
  blisko(lato.wschod, 2026, 5, 21, 2, 34); blisko(lato.zachod, 2026, 5, 21, 18, 50);
});

const topr = (stopien, termin = '2026-12-30 20:00') => `<svg>9</svg><span>Obowiązuje do:</span> <strong>${termin}</strong>
  <div><span>Stopień zagrożenia:</span><strong>${stopien}</strong></div><strong>tendencja rosnąca</strong><h4>Stopień zagrożenia:</h4><span>umiarkowany</span>`;

test('stopień lawinowy TOPR czytamy tylko wtedy, gdy liczba i słowo się zgadzają', () => {
  assert.deepEqual(zTopr(topr('2 – umiarkowany')), { stopien: 2, do: Date.UTC(2026, 11, 30, 19), tendencja: 'rosnąca' });
  assert.equal(zTopr(topr('5 &#8211; bardzo wysoki')).stopien, 5);
  assert.equal(zTopr(topr('3 – umiarkowany')), null);
  assert.equal(zTopr(topr('2 / 3')), null);
  assert.equal(zTopr(topr('2 – umiarkowany', 'jutro')), null);
  assert.equal(zTopr(topr('2 – umiarkowany') + topr('3 – znaczny')).stopien, 3); // osobno Wysokie i Zachodnie: liczy się wyższy
  assert.equal(zTopr('<p>Brak komunikatu</p>'), null);
});

test('czas z komunikatu TOPR jest polski, też latem', () => {
  assert.equal(zPolskiego('2026-12-30 20:00'), Date.UTC(2026, 11, 30, 19));
  assert.equal(zPolskiego('2027-04-20 20:00'), Date.UTC(2027, 3, 20, 18));
});

test('ze słowackiego biuletynu liczą się tylko Tatry i najwyższy stopień', () => {
  const b = (regiony, ...oceny) => ({
    regions: regiony.map((regionID) => ({ regionID })), validTime: { startTime: '2026-12-28T23:00:00Z', endTime: '2026-12-29T23:00:00Z' },
    dangerRatings: oceny.map(([mainValue, lowerBound]) => ({ mainValue, elevation: lowerBound ? { lowerBound } : undefined })),
  });
  const w = zHzs({ bulletins: [b(['SK-01', 'SK-04'], ['low'], ['moderate', 'treeline']), b(['SK-03'], ['low'], ['considerable', '1600']), b(['SK-06'], ['high', '1200'])] });
  assert.deepEqual([w.stopien, w.powyzej], [3, 1600]);
  assert.equal(zHzs({ bulletins: [b(['SK-01'], ['no_rating'])] }), null);
});

test('nieudane sprawdzenie ostrzeżeń to nie to samo co brak ostrzeżeń', () => {
  const dane = { lista: [], braki: [], ms: 0 }, zakopane = { kraj: 'PL', nazwa: 'tatrzański', tatry: true }, krakow = { kraj: 'PL', nazwa: 'Kraków', tatry: false };
  assert.equal(pewnosc(dane, zakopane), 'znane');
  assert.equal(pewnosc(undefined, zakopane), 'czeka');
  assert.equal(pewnosc(dane, undefined), 'czeka');
  assert.equal(pewnosc(null, zakopane), 'nieznane');
  assert.equal(pewnosc(dane, null), 'nieznane');
  // W Tatrach liczą się oba kraje, a w Krakowie słowacki kanał nie ma znaczenia.
  assert.equal(pewnosc({ ...dane, braki: ['SK'] }, zakopane), 'nieznane');
  assert.equal(pewnosc({ ...dane, braki: ['SK'] }, krakow), 'znane');
});
