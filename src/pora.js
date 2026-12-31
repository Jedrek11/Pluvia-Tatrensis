// „Kiedy wyjść”: które godziny dnia są najlepsze pogodowo. Ocenia opad, wiatr, burze, mgłę i mróz według
// wszystkich modeli naraz. Oficjalne ostrzeżenia mają pierwszeństwo, bo modele zaniżają wiatr na grani.
import { el, godzina, stopnie, dataDnia, MIN } from './pomoc.js';
import { rodzajGodziny } from './opad.js';
import { slonce } from './slonce.js';

const GODZ = 60 * MIN;
const WIECZOR = 5 * GODZ; // tyle po zachodzie sprawdzamy, czy powrót nie wypadnie w załamaniu pogody
const GORY_OD_M = 1000; // od tej wysokości celu liczą się ostrzeżenia dla gór
export const ZLE = 0, SREDNIO = 1, DOBRZE = 2;

const rosnaco = (t) => t.filter((v) => v != null).sort((a, b) => a - b);
const mediana = (t) => { const s = rosnaco(t); return s.length ? s[s.length >> 1] : null; };
/** Dla wiatru ostrożniej niż średnia: druga najwyższa wartość, a przy dwóch modelach najwyższa. */
const ostroznie = (t) => { const s = rosnaco(t); return s.length > 2 ? s.at(-2) : s.at(-1) ?? null; };

/** modele: ta sama godzina z różnych źródeł; alarmy: ostrzeżenia obowiązujące w tej godzinie. */
export function ocen(modele, alarmy = []) {
  const powody = [];
  const dodaj = (ocena, typ, wartosc) => powody.push({ ocena, typ, wartosc });
  const mokre = modele.filter((g) => g.opad >= 0.1), udzial = mokre.length / modele.length;
  if (udzial >= 0.5) dodaj(mediana(mokre.map((g) => g.opad)) >= 0.5 ? ZLE : SREDNIO, 'opad', rodzajGodziny(mokre.reduce((a, b) => (b.opad > a.opad ? b : a))));
  else if (udzial >= 0.3) dodaj(SREDNIO, 'moze', null);
  const burze = modele.filter((g) => g.kod >= 95).length;
  if (burze) dodaj(burze > 1 ? ZLE : SREDNIO, 'burza', burze > 1);
  const wiatr = ostroznie(modele.map((g) => g.porywy));
  if (wiatr >= 40) dodaj(wiatr >= 60 ? ZLE : SREDNIO, 'wiatr', wiatr);
  const odczuwalna = mediana(modele.map((g) => g.odczuwalna));
  if (odczuwalna != null && odczuwalna <= -15) dodaj(odczuwalna <= -25 ? ZLE : SREDNIO, 'mroz', odczuwalna);
  if (odczuwalna >= 32) dodaj(odczuwalna >= 37 ? ZLE : SREDNIO, 'upal', odczuwalna);
  const widac = mediana(modele.map((g) => g.widzialnosc));
  if (widac != null && widac < 500) dodaj(SREDNIO, 'mgla', widac);
  for (const o of alarmy) dodaj(o.typ === 2 && o.stopien === 1 ? SREDNIO : ZLE, 'alarm', o);
  return { ocena: Math.min(DOBRZE, ...powody.map((p) => p.ocena)), powody };
}

/** Które ostrzeżenia dotyczą celu na tej wysokości. Mróz i upał oceniamy sami, a wezbrania nie dotyczą szlaków. */
export const alarmyDla = (lista, wysokosc) => lista.filter((o) => [1, 2, 3, 10].includes(o.typ) && (!(o.nazwa.includes('w górach') || o.obok) || wysokosc >= GORY_OD_M));

const OPISY = {
  opad: (w) => w[0],
  moze: () => 'może popadać',
  burza: (w) => (w.some(Boolean) ? 'burze' : 'możliwa burza'),
  wiatr: (w) => `wiatr do ${Math.round(Math.max(...w))} km/h`,
  mroz: (w) => `mróz, na wietrze jak ${stopnie(Math.min(...w))}`,
  upal: (w) => `upał, jakby było ${stopnie(Math.max(...w))}`,
  mgla: () => 'mgła albo chmura na szlaku',
  alarm: (w) => { const o = w.reduce((a, b) => (b.stopien > a.stopien ? b : a)); return `ostrzeżenie: ${o.nazwa[0].toLowerCase()}${o.nazwa.slice(1)}${o.wiatr ? ` do ${o.wiatr.at(-1)} km/h` : ''}`; },
};
/** Najważniejsze powody z kilku godzin, najwyżej dwa. Przy ostrzeżeniu o wietrze nie powtarzamy wiatru z modeli. */
export function powody(godziny) {
  const zbior = new Map();
  for (const g of godziny) for (const p of g.powody) {
    const z = zbior.get(p.typ) ?? { typ: p.typ, waga: 0, wartosci: [] };
    z.waga += (p.typ === 'alarm' ? 100 : 0) + (p.ocena === ZLE ? 10 : 1); z.wartosci.push(p.wartosc);
    zbior.set(p.typ, z);
  }
  if (zbior.get('alarm')?.wartosci.some((o) => o.typ === 1)) zbior.delete('wiatr');
  return [...zbior.values()].sort((a, b) => b.waga - a.waga).slice(0, 2).map((z) => OPISY[z.typ](z.wartosci));
}

/** Najdłuższy ciąg godzin z oceną co najmniej `prog`. */
function najdluzszy(godziny, prog) {
  let naj = null, od = -1;
  for (let i = 0; i <= godziny.length; i++) {
    if (i < godziny.length && godziny[i].ocena >= prog) { if (od < 0) od = i; continue; }
    if (od >= 0 && (!naj || i - od > naj.do - naj.od)) naj = { od, do: i };
    od = -1;
  }
  return naj && naj.do - naj.od >= 2 ? naj : null;
}

/** Dni z oceną każdej godziny między wschodem a zachodem słońca. */
export function pory(zrodla, cel, alarmy, teraz, ile = 3) {
  const dni = [], od = Math.floor(teraz / GODZ) * GODZ;
  const mapy = zrodla.map((z) => new Map(z.godziny.map((g) => [g.ms, g])));
  const swoje = alarmyDla(alarmy, cel.wysokosc ?? 0);
  for (let ms = od; ms < od + 110 * GODZ && dni.length <= ile; ms += GODZ) {
    const s = slonce(ms, cel.lat, cel.lon), srodek = ms + GODZ / 2;
    if (srodek < s.wschod || srodek > s.zachod + WIECZOR) continue;
    const modele = mapy.map((m) => m.get(ms)).filter(Boolean);
    if (modele.length < 2) break;
    const d = dataDnia(ms);
    if (dni.at(-1)?.d !== d) dni.push({ d, godziny: [], wieczor: [], odRana: ms < s.wschod + GODZ });
    dni.at(-1)[srodek > s.zachod ? 'wieczor' : 'godziny'].push({ ms, ...ocen(modele, swoje.filter((o) => o.od < ms + GODZ && o.do > ms)), izoterma: mediana(modele.map((g) => g.izoterma)) });
  }
  // Ostatni dzień mógł zostać urwany, a z dzisiejszego zostać za mało, żeby dokądś wyjść.
  return dni.slice(0, ile).filter((x) => x.godziny.length >= 2).map((x) => {
    const dobre = najdluzszy(x.godziny, DOBRZE), okno = dobre ?? najdluzszy(x.godziny, SREDNIO);
    const srodek = x.godziny[x.godziny.length >> 1];
    return { ...x, okno, stan: dobre ? DOBRZE : okno ? SREDNIO : ZLE, izoterma: srodek.izoterma };
  });
}

/** Gdy po zmroku robi się groźnie, trzeba to wiedzieć przed wyjściem, nawet jeśli dzień jest piękny. */
function poZmroku(wieczor) {
  const zle = wieczor.filter((g) => g.ocena === ZLE).map((g) => ({ powody: g.powody.filter((p) => p.ocena === ZLE && ['wiatr', 'burza', 'alarm'].includes(p.typ)) }));
  const [w] = powody(zle);
  return w ? `po zmroku ${w}` : '';
}

/** Jedno zdanie o dniu: kiedy najlepiej i co przeszkadza poza tym. */
export function opisPory(dzien) {
  const { glowne, reszta } = opisDnia(dzien);
  return { glowne, reszta: [reszta, dzien.stan !== ZLE && poZmroku(dzien.wieczor)].filter(Boolean).join(', ') };
}
function opisDnia({ godziny, okno, stan, odRana }) {
  const calosc = odRana ? 'przez cały dzień' : 'do zmroku';
  const zakres = okno && `${godzina(godziny[okno.od].ms)}–${godzina(godziny[okno.do - 1].ms + GODZ)}`;
  if (stan === ZLE) return { glowne: 'lepiej odpuścić', reszta: powody(godziny).join(', ') };
  const caly = okno.do - okno.od === godziny.length;
  const w = powody(godziny.slice(okno.od, okno.do)), przed = powody(godziny.slice(0, okno.od)), po = powody(godziny.slice(okno.do));
  if (stan === SREDNIO) return { glowne: caly ? `tak sobie ${calosc}` : `tak sobie ${zakres}`, reszta: w.join(', ') };
  return { glowne: caly ? `dobrze ${calosc}` : `najlepiej ${zakres}`, reszta: po.length ? `potem ${po.join(', ')}` : przed.length ? `wcześniej ${przed.join(', ')}` : '' };
}

const dlugi = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'long' });
const NAPISY = ['źle', 'tak sobie', 'dobrze'];

export function pokazPory(kontener, dni, teraz, { lawinowy, ostrzezenia }, naWybor) {
  // Zanim przyjdą ostrzeżenia, nie obiecujemy dobrej pogody.
  kontener.hidden = !dni.length || ostrzezenia === 'czeka';
  if (kontener.hidden) return;
  const nazwa = (ms) => (dataDnia(ms) === dataDnia(teraz) ? 'Dziś' : dataDnia(ms) === dataDnia(teraz + 24 * GODZ) ? 'Jutro' : dlugi.format(ms).replace(/^./, (c) => c.toUpperCase()));
  kontener.replaceChildren(
    el('h2', {}, 'Kiedy wyjść'),
    ...(ostrzezenia === 'nieznane' ? [el('p.pora-uwaga', {}, 'Uwaga: nie udało się sprawdzić ostrzeżeń, więc tutaj ich nie ma.')] : []),
    el('div.pory-lista', {}, dni.map((d) => {
      const { glowne, reszta } = opisPory(d);
      return el('button.pora', { type: 'button', onclick: () => naWybor(d.godziny[d.okno?.od ?? 0].ms) },
        el('span.pora-opis', {}, el('b', {}, nazwa(d.godziny[0].ms)), ` ${glowne}`),
        reszta && el('span.pora-reszta', {}, reszta),
        el('span.pora-pasek', { 'aria-hidden': 'true' }, d.godziny.map((g, i) => el(`i.ocena-${g.ocena}`, { title: `${godzina(g.ms)}: ${NAPISY[g.ocena]}${g.powody.length ? `, ${powody([g]).join(', ')}` : ''}` },
          i % 3 === 0 && el('span', {}, godzina(g.ms).slice(0, 2).replace(/^0/, ''))))),
        d.izoterma != null && el('span.pora-zero', {}, d.izoterma < 300 ? 'mróz wszędzie' : `mróz od ok. ${Math.round(d.izoterma / 50) * 50} m w górę`));
    })),
    el('p.wskazowka', {}, 'To tylko pogoda za dnia. Lawiny sprawdź osobno', lawinowy >= 3 ? `, dziś po słowackiej stronie zagrożenie sięga ${lawinowy} w skali do 5.` : '.'),
  );
}
