// Dostęp do pól modelu ALADIN na mapę: prosisz o warstwę i godzinę, dostajesz pole w siatce mapy.
import Pracownik from './pracownik.js?worker';
import { MIN } from '../pomoc.js';

const GODZ = 60 * MIN;
const WARSTWY_PLIKU = { opad: 1 }; // opad „o 20:00” to suma z godziny 20–21, a ta leży w pliku na 21:00

export function stworzModel({ naJest }) {
  const pracownik = new Pracownik();
  const czekaja = new Map(), pamiec = new Map();
  let nr = 0, zakres = null, sprawdzono = 0, start = 0;

  pracownik.onmessage = ({ data: d }) => {
    if (d.typ === 'jest') return naJest(d.warstwa, d.ms - (WARSTWY_PLIKU[d.warstwa] ?? 0) * GODZ);
    const c = czekaja.get(d.nr);
    czekaja.delete(d.nr);
    if (d.blad) c?.nie(new Error(d.blad)); else c?.tak(d.dane);
  };
  pracownik.onerror = (e) => { for (const c of czekaja.values()) c.nie(new Error(e.message)); czekaja.clear(); };

  // Suma zależy też od tego, od kiedy liczymy.
  const kluczPola = (warstwa, ms) => `${warstwa}/${warstwa === 'suma' ? `${start}/` : ''}${wPliku(warstwa, ms)}`;
  const wPliku = (warstwa, ms) => Math.floor(ms / GODZ) * GODZ + (WARSTWY_PLIKU[warstwa] ?? 0) * GODZ;

  return {
    /** Sprawdza, czy jest nowszy przebieg modelu. Zwraca {od, do} albo rzuca błąd. */
    async odswiez() {
      if (zakres && Date.now() - sprawdzono < 20 * MIN) return zakres;
      const o = await fetch('/api/model');
      if (!o.ok) throw new Error(`model ${o.status}`);
      const nowy = await o.json();
      sprawdzono = Date.now();
      if (nowy.przebieg !== zakres?.przebieg) pamiec.clear();
      return (zakres = nowy);
    },
    zakres: () => zakres,
    /** Od tej godziny liczymy sumę opadu. */
    sumujOd(ms) { start = ms; },
    ma: (warstwa, ms) => Boolean(zakres && wPliku(warstwa, ms) > zakres.od && wPliku(warstwa, ms) <= zakres.do),
    /** Gotowe pole, jeśli już je mamy pod ręką. */
    podReka: (warstwa, ms) => pamiec.get(kluczPola(warstwa, ms))?.pole ?? null,
    pole(warstwa, ms) {
      const klucz = kluczPola(warstwa, ms);
      const jest = pamiec.get(klucz);
      if (jest) { pamiec.delete(klucz); pamiec.set(klucz, jest); return jest.obietnica; }
      const wpis = { pole: null };
      wpis.obietnica = new Promise((tak, nie) => {
        czekaja.set(++nr, { tak, nie });
        pracownik.postMessage({ typ: 'pole', nr, przebieg: zakres.przebieg, warstwa, od: start, ms: wPliku(warstwa, ms) });
      });
      wpis.obietnica.then((p) => { wpis.pole = p; }, () => pamiec.delete(klucz));
      pamiec.set(klucz, wpis);
      // Gotowe pola są duże, więc trzymamy ich tylko kilkanaście; surowe czekają w wątku.
      if (pamiec.size > 14) pamiec.delete(pamiec.keys().next().value);
      return wpis.obietnica;
    },
    /** Pobiera w tle godziny, które za chwilę będą potrzebne do odtwarzania: [[warstwa, ms], …]. */
    zapas(lista) {
      if (zakres) pracownik.postMessage({ typ: 'zapas', przebieg: zakres.przebieg, lista: lista.map(([warstwa, ms]) => ({ przebieg: zakres.przebieg, warstwa, ms: wPliku(warstwa, ms) })) });
    },
  };
}
