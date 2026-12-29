// Kafelki z najbliższymi dniami: niebo, temperatura, opad i wiatr na pierwszy rzut oka.
import { el, dataDnia, stopnie } from './pomoc.js';
import { ikona, niebo } from './ikony.js';
import { ilosc } from './opad.js';
import { przygotuj, sumaDnia } from './porownanie.js';

const skrot = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'short' }), numer = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric' });
const nazwaKafla = (ms) => skrot.format(ms).replace('.', '').replace(/^./, (c) => c.toUpperCase());

/** Obrazek dnia: gdy pada przez co najmniej dwie godziny, liczy się opad, inaczej niebo za dnia. */
function obrazek(godziny) {
  const mokre = godziny.filter((g) => g.opad >= 0.1);
  if (mokre.length >= 2) return niebo(mokre.reduce((a, b) => (b.opad > a.opad ? b : a)));
  const jasne = godziny.filter((g) => g.dzien);
  const zbior = jasne.length ? jasne : godziny;
  const licz = new Map();
  for (const g of zbior) { const n = niebo(g); licz.set(n, (licz.get(n) ?? 0) + 1); }
  return [...licz].sort((a, b) => b[1] - a[1])[0][0];
}

/** Wybrane źródło, a gdy tak daleko nie sięga, pierwsze, które obejmuje cały dzień. */
export function podsumuj(zrodla, wybrane, teraz) {
  const dane = przygotuj(zrodla, teraz);
  const kolejnosc = [...dane.rzedy].sort((a, b) => (b.id === wybrane) - (a.id === wybrane) || (b.id === 'ecmwf_ifs') - (a.id === 'ecmwf_ifs'));
  return dane.dni.map((d, i) => {
    const okres = i ? d : { ...d, od: dane.teraz }; // z dzisiaj zostaje tylko to, co przed nami
    for (const r of kolejnosc) {
      const s = sumaDnia(r, okres);
      if (!s) continue;
      const g = r.godziny.slice(okres.od, okres.do), porywy = g.map((x) => x.porywy).filter((x) => x != null);
      return { ms: d.ms, zrodlo: r, zastepstwo: r.id !== wybrane, ...s, obrazek: obrazek(g), porywy: porywy.length ? Math.max(...porywy) : null };
    }
    return { ms: d.ms, zrodlo: null };
  });
}

export function pokazDni(kontener, dni, teraz, naWybor) {
  kontener.replaceChildren(...dni.filter((d) => d.zrodlo).map((d) => {
    const dzis = dataDnia(d.ms) === dataDnia(teraz);
    return el('button.dzien-kafel', { type: 'button', title: `Prognoza ${d.zrodlo.nazwa}`, onclick: () => naWybor(d) },
      el('span.dzien-nazwa', {}, dzis ? 'Dziś' : nazwaKafla(d.ms), ' ', el('small', {}, numer.format(d.ms))),
      ikona(d.obrazek),
      el('b.dzien-max', { title: 'Najcieplej' }, stopnie(d.tMax)),
      el('span.dzien-min', { title: 'Najzimniej' }, stopnie(d.tMin)),
      el(ilosc(d) ? 'span.dzien-opad' : 'span.dzien-opad.nic', {}, (ilosc(d) || 'nie pada').split(' + ').map((t) => el('span', {}, t))),
      el(`span.dzien-wiatr${d.porywy >= 60 ? '.mocny' : ''}`, { title: 'Najsilniejszy wiatr' }, ...(d.porywy == null ? [] : [ikona('wiatr'), `${Math.round(d.porywy)}`, el('small', {}, 'km/h')])));
  }));
}
