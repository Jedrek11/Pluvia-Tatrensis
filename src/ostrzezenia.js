// Które ostrzeżenia dotyczą wybranego miejsca. W Tatrach pokazujemy też te zza grani, bo wiatr nie zna granicy.
import { el, godzina, dataDnia, MIN } from './pomoc.js';
import { ikona } from './ikony.js';

const TATRY_PL = ['PL1217'];
const TATRY_SK = ['SK706', 'SK505', 'SK703', 'SK510'];
const GODZ = 60 * MIN;

/** Szuka powiatu po nazwie; w Polsce kod województwa rozróżnia powiaty o tej samej nazwie. */
export function pasuje(o, okolica) {
  if (!okolica || !o.kod.startsWith(okolica.kraj)) return false;
  if (okolica.kraj === 'PL' && !o.kod.startsWith(`PL${okolica.woj}`)) return false;
  return o.obszar.toLocaleLowerCase('pl') === okolica.nazwa.toLocaleLowerCase('pl');
}

/** Z kilku takich samych ostrzeżeń na ten sam czas zostaje najwyższy stopień. */
export function wybierz(lista, okolica, teraz) {
  if (!okolica) return [];
  const swoje = lista.filter((o) => o.do > teraz && pasuje(o, okolica));
  const zaGrania = !okolica.tatry ? [] : lista.filter((o) => o.do > teraz && (okolica.kraj === 'PL' ? TATRY_SK : TATRY_PL).includes(o.kod));
  const wynik = [];
  for (const [zbior, obok] of [[swoje, false], [zaGrania, true]]) {
    for (const o of [...zbior].sort((a, b) => b.stopien - a.stopien || a.od - b.od)) {
      if (!wynik.some((x) => x.typ === o.typ && x.obok === obok && x.od < o.do && o.od < x.do && (obok || x.kod === o.kod))) wynik.push({ ...o, obok });
    }
  }
  return wynik.sort((a, b) => a.obok - b.obok || a.od - b.od);
}

const okolice = new Map();
/** Miejscowa nazwa powiatu z OpenStreetMap, bo takich samych używają IMGW i SHMÚ. */
export async function okolica({ lat, lon }, signal) {
  const klucz = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (okolice.has(klucz)) return okolice.get(klucz);
  const q = new URLSearchParams({ format: 'jsonv2', lat: lat.toFixed(3), lon: lon.toFixed(3), zoom: 8, namedetails: 1, 'accept-language': 'pl' });
  const o = await fetch(`https://nominatim.openstreetmap.org/reverse?${q}`, { signal });
  const { address: a = {}, namedetails: { name: pelna } = {} } = await o.json();
  const kraj = a.country_code?.toUpperCase();
  const wynik = !['PL', 'SK'].includes(kraj) || !pelna ? null
    : { kraj, woj: a['ISO3166-2-lvl4']?.slice(3), nazwa: pelna.replace(/^(powiat|okres)\s+|\s+[IV]+$/gi, '').replace(' - ', ' '), tatry: lat > 48.95 && lat < 49.42 && lon > 19.5 && lon < 20.6 };
  okolice.set(klucz, wynik);
  return wynik;
}

function kiedy({ od, do: koniec }, teraz) {
  const dzien = (ms) => (dataDnia(ms) === dataDnia(teraz) ? 'dziś' : dataDnia(ms) === dataDnia(teraz + 24 * GODZ) ? 'jutro'
    : new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'short', day: 'numeric', month: 'numeric' }).format(ms));
  const doKiedy = dataDnia(koniec) === dataDnia(teraz) ? `do ${godzina(koniec)}` : `do ${dzien(koniec).replace('jutro', 'jutra')}, ${godzina(koniec)}`;
  if (od <= teraz) return `trwa ${doKiedy}`;
  return dataDnia(od) === dataDnia(koniec) ? `${dzien(od)} ${godzina(od)}–${godzina(koniec)}` : `${dzien(od)} od ${godzina(od)} ${doKiedy}`;
}

export function pokazOstrzezenia(kontener, lista, teraz) {
  kontener.hidden = !lista.length;
  kontener.replaceChildren(...lista.map((o) => el(`details.ostrzezenie.stopien-${o.stopien}`, {},
    el('summary', {}, ikona('ostrzezenie'),
      el('span', {}, el('b', {}, `${o.nazwa}${o.wiatr ? ` do ${o.wiatr.at(-1)} km/h` : ''}`), el('span.ostrzezenie-stopien', {}, `stopień ${o.stopien} z 3`),
        el('span.ostrzezenie-kiedy', {}, `${o.obok ? (o.kod.startsWith('SK') ? 'Słowacka strona Tatr, ' : 'Polska strona Tatr, ') : ''}${kiedy(o, teraz)}`))),
    el('p', { lang: o.kod.startsWith('SK') ? 'sk' : 'pl' }, o.opis),
    el('p', {}, el('a', { href: o.kod.startsWith('SK') ? 'https://www.shmu.sk/sk/?page=987' : 'https://meteo.imgw.pl/dyn/?osmet=true', target: '_blank', rel: 'noreferrer' }, `Komunikat ${o.kod.startsWith('SK') ? 'SHMÚ' : 'IMGW'}, powiat ${o.obszar}`)))));
}
