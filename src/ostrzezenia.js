// Które ostrzeżenia dotyczą wybranego miejsca. W Tatrach pokazujemy też te zza grani, bo wiatr nie zna granicy.
import { el, godzina, dataDnia, MIN } from './pomoc.js';
import { ikona } from './ikony.js';

const TATRY_PL = ['PL1217'];
const TATRY_SK = ['SK706', 'SK505', 'SK703', 'SK510'];
const GODZ = 60 * MIN;

/** Szuka powiatu po nazwie; w Polsce kod województwa rozróżnia powiaty o tej samej nazwie. */
export function pasuje(o, okolica) {
  if (!okolica?.kraj || !o.kod.startsWith(okolica.kraj)) return false;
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

/**
 * Czy wiemy, jakie ostrzeżenia obowiązują: 'czeka', 'nieznane' albo 'znane'. Pusta lista to dobra wiadomość
 * tylko wtedy, gdy naprawdę ją sprawdziliśmy. undefined znaczy „jeszcze się wczytuje”, null „nie udało się”.
 */
export function pewnosc(dane, okolica) {
  if (dane === null || okolica === null) return 'nieznane';
  if (!dane || !okolica) return 'czeka';
  return dane.braki.some((kraj) => kraj === okolica.kraj || okolica.tatry) ? 'nieznane' : 'znane';
}

// Powiaty się nie zmieniają, więc zapamiętujemy je na stałe: bez zasięgu dalej wiadomo, które ostrzeżenia pasują.
const PAMIEC = 'pluvia-okolice';
const okolice = new Map((() => { try { return JSON.parse(localStorage.getItem(PAMIEC)) ?? []; } catch { return []; } })());
/** Miejscowa nazwa powiatu z OpenStreetMap, bo takich samych używają IMGW i SHMÚ. */
export async function okolica({ lat, lon }, signal) {
  const klucz = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (okolice.has(klucz)) return okolice.get(klucz);
  const q = new URLSearchParams({ format: 'jsonv2', lat: lat.toFixed(3), lon: lon.toFixed(3), zoom: 8, namedetails: 1, 'accept-language': 'pl' });
  const o = await fetch(`https://nominatim.openstreetmap.org/reverse?${q}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) });
  if (!o.ok) throw new Error(`Nominatim ${o.status}`);
  const { address: a = {}, namedetails: { name: pelna } = {} } = await o.json();
  const kraj = a.country_code?.toUpperCase();
  if (['PL', 'SK'].includes(kraj) && !pelna) throw new Error('powiat bez nazwy');
  const wynik = !['PL', 'SK'].includes(kraj) ? { kraj: null, nazwa: '', tatry: false } // tu nie mamy ostrzeżeń
    : { kraj, woj: a['ISO3166-2-lvl4']?.slice(3), nazwa: pelna.replace(/^(powiat|okres)\s+|\s+[IV]+$/gi, '').replace(' - ', ' '), tatry: lat > 48.95 && lat < 49.42 && lon > 19.5 && lon < 20.6 };
  okolice.set(klucz, wynik);
  try { localStorage.setItem(PAMIEC, JSON.stringify([...okolice].slice(-80))); } catch { /* bez pamięci zapytamy ponownie */ }
  return wynik;
}

const DZIEN = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'], DO_DNIA = ['niedzieli', 'poniedziałku', 'wtorku', 'środy', 'czwartku', 'piątku', 'soboty'];
function kiedy({ od, do: koniec }, teraz) {
  const dzien = (ms, nazwy, jutro) => {
    const d = dataDnia(ms);
    return d === dataDnia(teraz) ? 'dziś' : d === dataDnia(teraz + 24 * GODZ) ? jutro : `${nazwy[new Date(d).getUTCDay()]} ${+d.slice(8)}.${d.slice(5, 7)}`;
  };
  const doKiedy = dataDnia(koniec) === dataDnia(teraz) ? `do ${godzina(koniec)}` : `do ${dzien(koniec, DO_DNIA, 'jutra')}, ${godzina(koniec)}`;
  if (od <= teraz) return `trwa ${doKiedy}`;
  return `${dzien(od, DZIEN, 'jutro')}, ${dataDnia(od) === dataDnia(koniec) ? `${godzina(od)}–${godzina(koniec)}` : `od ${godzina(od)} ${doKiedy}`}`;
}

/** Zdanie o tym, czego o ostrzeżeniach nie wiemy, albo null. */
function zastrzezenie(dane, wiadomo, teraz) {
  const link = (nazwa, href) => el('a', { href, target: '_blank', rel: 'noreferrer' }, nazwa);
  if (wiadomo === 'nieznane') return el('p.ostrzezenia-brak', { role: 'status' }, el('b', {}, 'Nie udało się sprawdzić ostrzeżeń. '), 'Zajrzyj do ', link('IMGW', 'https://meteo.imgw.pl/dyn/?osmet=true'), ' i ', link('SHMÚ', 'https://www.shmu.sk/sk/?page=987'), '.');
  if (wiadomo === 'znane' && teraz - dane.ms > GODZ) return el('p.ostrzezenia-brak', {}, `Ostrzeżenia sprawdzone ${dataDnia(dane.ms) === dataDnia(teraz) ? '' : `${dataDnia(dane.ms)} `}o ${godzina(dane.ms)}, nowszych nie udało się pobrać.`);
  return null;
}

export function pokazOstrzezenia(kontener, lista, teraz, dane, wiadomo) {
  const uwaga = zastrzezenie(dane, wiadomo, teraz);
  kontener.hidden = !lista.length && !uwaga;
  const wiersz = (o) => el(`details.ostrzezenie.stopien-${o.stopien}`, {},
    el('summary', {}, ikona('ostrzezenie'),
      el('span', {}, el('b', {}, `${o.nazwa}${o.wiatr ? ` do\u00a0${o.wiatr.at(-1)}\u00a0km/h` : ''}`),
        el('span.ostrzezenie-kiedy', {}, kiedy(o, teraz)),
        el('span.ostrzezenie-kiedy', {}, `stopień ${o.stopien} z 3${o.obok ? (o.kod.startsWith('SK') ? ', słowacka strona Tatr' : ', polska strona Tatr') : ''}`))),
    el('p', { lang: o.kod.startsWith('SK') ? 'sk' : 'pl' }, o.opis),
    el('p', {}, el('a', { href: o.kod.startsWith('SK') ? 'https://www.shmu.sk/sk/?page=987' : 'https://meteo.imgw.pl/dyn/?osmet=true', target: '_blank', rel: 'noreferrer' }, `Komunikat ${o.kod.startsWith('SK') ? 'SHMÚ' : 'IMGW'}, powiat ${o.obszar}`)));
  // Od razu widać najsilniejsze, reszta czeka pod jednym wierszem.
  const najsilniejsze = lista.length && lista.reduce((a, b) => (b.stopien > a.stopien ? b : a)), reszta = lista.filter((o) => o !== najsilniejsze);
  const rozwiniete = kontener.querySelector('.ostrzezenia-reszta')?.open ?? false;
  kontener.replaceChildren(...[
    uwaga, najsilniejsze && wiersz(najsilniejsze),
    reszta.length === 1 ? wiersz(reszta[0]) : reszta.length > 1 && el('details.ostrzezenia-reszta', { open: rozwiniete }, el('summary', {}, `Jeszcze ${reszta.length} ostrzeżenia`.replace(/([5-9]|1\d) ostrzeżenia/, '$1 ostrzeżeń')), reszta.map(wiersz)),
  ].filter(Boolean));
}
