import test from 'node:test';
import assert from 'node:assert/strict';
import { slonce, gdzieSlonce, gdzieKsiezyc } from '../src/slonce.js';
import { PASMA, AZYMUT_OD, AZYMUT_DO, GIEWONT } from '../src/gran.js';

const LAT = 49.2992, LON = 19.9496, blisko = (a, b, ile, co) => assert.ok(Math.abs(a - b) <= ile, `${co}: ${a}, miało być ${b}`);

test('słońce w południe stoi na południu na właściwej wysokości', () => {
  const zima = slonce(Date.UTC(2026, 11, 29, 12), LAT, LON), p = gdzieSlonce((zima.wschod + zima.zachod) / 2, LAT, LON);
  blisko(p.azymut, 180, 0.8, 'azymut'); blisko(p.wys, 90 - LAT - 23.2, 0.5, 'wysokość');
});
test('o wschodzie i zachodzie słońce jest na horyzoncie', () => {
  for (const d of [Date.UTC(2026, 11, 29, 12), Date.UTC(2026, 5, 21, 12), Date.UTC(2027, 2, 20, 12)]) {
    const s = slonce(d, LAT, LON);
    blisko(gdzieSlonce(s.wschod, LAT, LON).wys, -0.8, 0.5, 'wschód'); blisko(gdzieSlonce(s.zachod, LAT, LON).wys, -0.8, 0.5, 'zachód');
    assert.ok(gdzieSlonce(s.wschod, LAT, LON).azymut < 180 && gdzieSlonce(s.zachod, LAT, LON).azymut > 180);
  }
});
test('księżyc: pełnia i nów wypadają wtedy, gdy trzeba', () => {
  assert.ok(gdzieKsiezyc(Date.UTC(2026, 7, 28, 4, 18), LAT, LON).oswietlenie > 0.99, 'pełnia 28 sierpnia 2026');
  assert.ok(gdzieKsiezyc(Date.UTC(2026, 7, 12, 17, 36), LAT, LON).oswietlenie < 0.01, 'nów 12 sierpnia 2026, zaćmienie Słońca');
});
test('Giewont jest najwyższym punktem swojego pasma i stoi tam, gdzie krzyż', () => {
  const g = PASMA[2], i = g.indexOf(Math.max(...g)), az = AZYMUT_OD + (AZYMUT_DO - AZYMUT_OD) * i / (g.length - 1);
  blisko(az, GIEWONT, 0.6, 'azymut');
});
