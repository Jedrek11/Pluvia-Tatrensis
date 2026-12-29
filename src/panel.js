import { el, godzina, liczba, nazwaDnia, dataDnia, stopnie, MIN } from './pomoc.js';
import { ikona, niebo } from './ikony.js';
import { kolorMm, kolorCiepla } from './radar/kolory.js';
import { ilosc, rodzajGodziny, CM_NA_MM } from './opad.js';

const DOBA = 24;

let pokazany = '';
export function pokazWerdykt(kontener, w) {
  // Bez zmian nie ruszamy treści, żeby czytnik ekranu nie powtarzał jej przy każdej klatce radaru.
  const klucz = JSON.stringify(w);
  if (klucz === pokazany) return;
  pokazany = klucz;
  kontener.replaceChildren(
    el(`div.drogowskaz.${w.stan}`, {}, el('p.glowne', {}, w.glowne), el('p.drugie', {}, w.drugie)),
    ...[w.pozniej, w.stacja].filter(Boolean).map((t) => el('p.uwaga', {}, t)),
  );
}

/** Każde źródło jako wiersz z najbliższą dobą: od razu widać, które prognozy się zgadzają. */
export function pokazZrodla(kontener, zrodla, wybrane, teraz, naWybor) {
  const od = Math.floor(teraz / (60 * MIN)) * 60 * MIN;
  const godziny = Array.from({ length: DOBA }, (_, i) => od + i * 60 * MIN);
  const skala = el('div.skala', { 'aria-hidden': 'true' },
    godziny.map((ms, i) => el('span', {}, i % 6 === 0 ? godzina(ms).slice(0, 2) : '')));
  const wiersze = zrodla.map((z) => {
    const mapa = new Map(z.godziny.map((g) => [g.ms, g]));
    const suma = { deszcz: 0, snieg: 0 };
    const kratki = godziny.map((ms) => {
      const g = mapa.get(ms);
      if (g) { suma.deszcz += g.deszcz; suma.snieg += g.snieg; }
      const mokro = g?.opad >= 0.1;
      return el(mokro ? 'i.mokra' : g ? 'i' : 'i.brak', {
        title: g ? `${godzina(ms)}: ${mokro ? `${rodzajGodziny(g)} ${ilosc(g)}` : 'nie pada'}` : `${godzina(ms)}: brak prognozy`,
        style: mokro ? `background:${kolorMm(g.opad)}` : null,
      });
    });
    const ileMokrych = godziny.filter((ms) => mapa.get(ms)?.opad >= 0.1).length;
    return el('label.zrodlo', {},
      el('input', { type: 'radio', name: 'zrodlo', value: z.id, checked: z.id === wybrane, onchange: () => naWybor(z.id) }),
      el('span.zrodlo-nazwa', {}, z.nazwa),
      el('span.zrodlo-suma', {}, ilosc(suma) || 'nie pada'),
      el('span.zrodlo-opis', {}, z.opis),
      el('span.kratki', { role: 'img', 'aria-label': ileMokrych ? `pada przez ${ileMokrych} z 24 godzin` : 'przez 24 godziny nie pada' }, kratki));
  });
  kontener.replaceChildren(skala, ...wiersze);
}

export function pokazGodziny(kontener, zrodlo, teraz) {
  const od = Math.floor(teraz / (60 * MIN)) * 60 * MIN;
  const g = zrodlo.godziny.filter((x) => x.ms >= od);
  const dni = [];
  for (const x of g) {
    const d = dataDnia(x.ms);
    if (dni.at(-1)?.d !== d) dni.push({ d, ms: x.ms, ile: 0 });
    dni.at(-1).ile++;
  }
  // Temperatura jako gładka krzywa: każda komórka rysuje swój kawałek, a na granicach kawałki się schodzą.
  const temperatury = g.map((x) => x.temp), dol = Math.min(...temperatury), gora = Math.max(...temperatury), rozstep = Math.max(4, gora - dol);
  const y = (i) => 64 - ((temperatury[Math.max(0, Math.min(g.length - 1, i))] - dol) / rozstep) * 32; // komórka ma 74 jednostki wysokości
  const krzywa = (x, i) => {
    const t = document.createElement('template'), a = (y(i - 1) + y(i)) / 2, b = (y(i) + y(i + 1)) / 2, linia = `M0 ${a.toFixed(1)}Q50 ${y(i).toFixed(1)} 100 ${b.toFixed(1)}`;
    t.innerHTML = `<svg viewBox="0 0 100 74" preserveAspectRatio="none" aria-hidden="true" style="--barwa:${kolorCiepla(x.temp)}"><path class="pole" d="${linia}V74H0Z"/><path class="linia" d="${linia}"/></svg>`;
    return [t.content.firstChild, el('span', { style: `--y:${(((y(i) - 27) / 74) * 4.6).toFixed(2)}` }, stopnie(x.temp))];
  };
  const nowyDzien = (x, i) => i > 0 && dataDnia(x.ms) !== dataDnia(g[i - 1].ms);
  const wiersz = (nazwa, komorka, klasa) =>
    el(`tr.${klasa}`, {}, el('th', { scope: 'row' }, nazwa), g.map((x, i) => el(`td${nowyDzien(x, i) ? '.dzien' : ''}${x.dzien === false ? '.noc' : ''}`, {}, komorka(x, i))));
  const jestDeszcz = g.some((x) => x.deszcz > 0), jestSnieg = g.some((x) => x.snieg > 0);
  const ile = (v, woda) => (v > 0 ? el('span.mm', { style: `--mm:${kolorMm(woda)}` }, liczba(v)) : el('span.zero', {}, '0'));
  const przewin = kontener.firstChild?.scrollLeft ?? 0;
  const ramka = el('div.przewijane', { tabindex: 0, role: 'region', 'aria-label': `Prognoza godzinowa, ${zrodlo.nazwa}` },
    el('table', {},
      el('thead', {},
        el('tr.dni', {}, el('td'), dni.map((d, i) => el(i ? 'th.dzien' : 'th', { scope: 'colgroup', colspan: d.ile }, el('span', {}, i === 0 && d.ile < 4 ? 'dziś' : nazwaDnia(d.ms))))),
        el('tr.godziny', {}, el('th', { scope: 'col' }, 'Godz.'), g.map((x, i) => el(`th${nowyDzien(x, i) ? '.dzien' : ''}${x.dzien === false ? '.noc' : ''}`, { scope: 'col' }, godzina(x.ms).slice(0, 2))))),
      el('tbody', {},
        wiersz('Niebo', (x) => ikona(niebo(x)), 'niebo'),
        wiersz('Temp.', krzywa, 'temp'),
        g.some((x) => x.odczuwalna != null) && wiersz('Odczuwalnie', (x) => (x.odczuwalna == null ? '' : stopnie(x.odczuwalna)), 'odczuwalna'),
        (jestDeszcz || !jestSnieg) && wiersz('Deszcz, mm', (x) => ile(x.deszcz, x.deszcz), 'opad'),
        jestSnieg && wiersz('Śnieg, cm', (x) => ile(x.snieg, x.snieg / CM_NA_MM), 'opad'),
        g.some((x) => x.porywy != null) && wiersz('Wiatr do, km/h', (x) => (x.porywy == null ? '' : String(Math.round(x.porywy))), 'wiatr'))));
  kontener.replaceChildren(ramka);
  ramka.scrollLeft = przewin;
}
