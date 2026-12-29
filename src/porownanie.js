// Porównanie modeli na 5 dni: każdy model to jeden wykres słupkowy, a wspólny kursor czasu
// biegnie przez wszystkie naraz. Klik w dzień przybliża go do pojedynczych godzin.
import { el, godzina, liczba, nazwaDnia, dataDnia, stopnie, MIN } from './pomoc.js';
import { ikona, niebo } from './ikony.js';
import { ilosc, rodzajGodziny } from './opad.js';
import { stworzNiebo } from './niebo.js';

const GODZ = 60 * MIN;
const DNI = 5;
const pada = (g) => g?.opad >= 0.1;
const proc = (v) => `${(v * 100).toFixed(3)}%`;
const zGory = (s) => s[0].toUpperCase() + s.slice(1);
const krotkiDzien = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'short' });
const numerDnia = (ms) => +dataDnia(ms).slice(8);

/** Wspólna oś od północy dzisiaj przez 5 dni kalendarzowych (działa też przy zmianie czasu). */
export function przygotuj(zrodla, teraz) {
  const biezaca = Math.floor(teraz / GODZ) * GODZ;
  let ms = biezaca;
  while (dataDnia(ms - GODZ) === dataDnia(biezaca)) ms -= GODZ;
  const godziny = [], dni = [];
  for (; ; ms += GODZ) {
    const d = dataDnia(ms);
    if (dni.at(-1)?.d !== d) {
      if (dni.length === DNI) break;
      dni.push({ d, ms, od: godziny.length, do: godziny.length });
    }
    godziny.push(ms);
    dni.at(-1).do++;
  }
  const rzedy = zrodla.map((z) => {
    const mapa = new Map(z.godziny.map((g) => [g.ms, g]));
    return { ...z, godziny: godziny.map((h) => mapa.get(h) ?? null) };
  });
  return { godziny, dni, rzedy, teraz: godziny.indexOf(biezaca) };
}

/** Co modele razem mówią o jednej godzinie. */
export function zgoda(dane, i) {
  const maja = dane.rzedy.filter((r) => r.godziny[i]);
  const mokre = maja.filter((r) => pada(r.godziny[i]));
  const temp = maja.map((r) => r.godziny[i].temp);
  const glosy = new Map();
  for (const r of mokre) { const co = rodzajGodziny(r.godziny[i]); glosy.set(co, (glosy.get(co) ?? 0) + 1); }
  const [pierwszy, drugi] = [...glosy].sort((a, b) => b[1] - a[1]);
  const co = !pierwszy ? null : drugi?.[1] === pierwszy[1] ? 'deszcz ze śniegiem' : pierwszy[0];
  const najwiecej = mokre.length ? mokre.reduce((a, b) => (b.godziny[i].opad > a.godziny[i].opad ? b : a)) : null;
  const deszczu = mokre.reduce((s, r) => s + r.godziny[i].deszcz / r.godziny[i].opad, 0) / (mokre.length || 1);
  return { ile: mokre.length, z: maja.length, co, deszczu, najwiecej, tMin: Math.min(...temp), tMax: Math.max(...temp) };
}

export function odpowiedz(dane, i) {
  const s = zgoda(dane, i);
  if (!s.z) return { stan: 'czeka', glowne: 'Brak prognozy', drugie: 'Żadna prognoza nie sięga tak daleko.', s };
  const czesc = s.ile / s.z;
  const stan = czesc >= 0.6 ? 'pada' : czesc >= 0.3 ? 'moze' : 'sucho';
  const glowne = !s.ile ? 'Nie pada' : stan === 'pada' ? zGory(s.co) : stan === 'moze' ? `Może padać ${s.co}` : 'Raczej nie pada';
  const ile = s.najwiecej && `${s.najwiecej.nazwa}: ${ilosc(s.najwiecej.godziny[i])} w godzinę`;
  const opad = !s.ile ? (s.z === 1 ? `${dane.rzedy.find((r) => r.godziny[i]).nazwa} nie zapowiada deszczu ani śniegu.` : `Żadna z ${s.z} prognoz nie zapowiada deszczu ani śniegu.`)
    : s.ile === 1 ? `Zapowiada to tylko jedna prognoza. ${ile}.` : `Tak mówi ${s.ile} z ${s.z} prognoz. Najwięcej ${ile}.`;
  const t0 = stopnie(s.tMin), t1 = stopnie(s.tMax);
  return { stan, glowne, drugie: opad, temp: t0 === t1 ? t0 : `${t0} do ${t1}`, s };
}

/** Suma dnia, ale tylko gdy model obejmuje go w całości: połowa dnia udawałaby mały opad. */
export function sumaDnia(rzad, dzien) {
  const g = rzad.godziny.slice(dzien.od, dzien.do);
  if (g.some((x) => !x)) return null;
  const t = g.map((x) => x.temp);
  return {
    deszcz: g.reduce((s, x) => s + x.deszcz, 0), snieg: g.reduce((s, x) => s + x.snieg, 0),
    tMin: Math.min(...t), tMax: Math.max(...t),
  };
}

// Tak samo jak na osi czasu pod mapą: mżawkę widać, a ulewa mieści się w ramce.
const wysokosc = (mm) => Math.min(100, 22 + 26 * Math.log2(1 + mm));

/** Pogoda na niebie nad wykresami: średnia z tego, co mówią prognozy. Pada tylko wtedy, gdy mówi tak i napis. */
function pogoda(dane, i, { stan, s }) {
  const g = dane.rzedy.map((r) => r.godziny[i]).filter(Boolean), srednio = (t) => (t.length ? t.reduce((a, b) => a + b, 0) / t.length : null);
  const pewne = stan === 'pada' || stan === 'moze', chmury = srednio(g.map((x) => x.chmury).filter((x) => x != null)) ?? 60;
  return {
    mm: pewne ? srednio(g.filter(pada).map((x) => x.opad)) : 0, snieg: 1 - s.deszczu, chmury: pewne ? Math.max(75, chmury) : chmury,
    wiatr: srednio(g.map((x) => x.porywy).filter((x) => x != null)) ?? 10, mgla: g.filter((x) => x.kod === 45 || x.kod === 48).length * 2 > g.length ? 1 : 0,
    burza: pewne && g.filter((x) => x.kod >= 95).length * 2 > g.length,
  };
}

export function stworzPorownanie(okno) {
  let dane = null, kursor = 0, dzien = null, miejsce = {}, zywe = [], pokazane = '';

  const tytul = el('h2.por-tytul', { id: 'por-tytul' });
  const zamknij = el('button.por-zamknij', { type: 'button', 'aria-label': 'Zamknij porównanie', onclick: () => okno.close() });
  const czas = el('span.por-czas'), glowne = el('strong.por-glowne'), drugie = el('span.por-drugie'), temp = el('span.por-temp');
  const tablica = el('div.por-tablica', {}, czas, glowne, temp, drugie);
  const calosc = el('button.por-calosc', { type: 'button', onclick: () => przybliz(null) }, 'Całe 5 dni');
  const zakladki = el('div.por-dni', { role: 'group', 'aria-label': 'Przybliż dzień' });
  const dymek = el('span.por-dymek');
  const os = el('div.por-wnetrze');
  // Nad wykresami to samo niebo co w panelu, tylko dla godziny pod palcem: słońce wędruje nad granią razem z kursorem.
  const plotno = el('canvas', { 'aria-hidden': 'true' });
  const siatka = el('div.por-siatka', { role: 'slider', tabindex: 0, 'aria-label': 'Godzina prognozy' });
  okno.append(
    el('div.por-gora', {},
      el('div.por-niebo', {}, plotno, el('header.por-naglowek', {}, tytul, zamknij), tablica),
      el('div.por-rzad.por-nawigacja', {}, el('div.por-opis', {}, calosc), zakladki),
      el('div.por-rzad.por-os', {}, el('div.por-opis'), el('div.por-dymki', {}, el('div.por-tor', {}, os), dymek))),
    siatka,
    el('footer.por-stopka', {},
      el('span.por-klucz', {}, el('i.deszcz'), 'deszcz, mm'), el('span.por-klucz', {}, el('i.snieg'), 'śnieg, cm'),
      el('span', {}, 'Im wyższy słupek, tym mocniej pada w danej godzinie.')),
  );

  const obraz = stworzNiebo(plotno);

  const okres = () => (dzien == null ? { od: 0, do: dane.godziny.length } : dane.dni[dzien]);

  function ustawOkno() {
    const T = dane.godziny.length, o = okres();
    okno.style.setProperty('--ile', T / (o.do - o.od));
    okno.style.setProperty('--od', o.od / T);
    okno.classList.toggle('blisko', dzien != null);
    calosc.setAttribute('aria-pressed', dzien == null);
    [...zakladki.children].forEach((b, i) => b.setAttribute('aria-pressed', i === dzien));
  }

  function przybliz(ktory) {
    const poprzedni = dane.dni.find((d) => kursor >= d.od && kursor < d.do);
    dzien = ktory === dzien ? null : ktory;
    if (dzien != null) {
      const d = dane.dni[dzien];
      // Zostajemy przy tej samej porze dnia, żeby łatwo porównać na przykład dwa poranki.
      if (poprzedni !== d) kursor = Math.min(d.do - 1, d.od + (kursor - poprzedni.od));
    }
    ustawOkno();
    wskaz(kursor);
  }

  /** Przesuwa kursor. Nie rysuje wykresów od nowa, więc nadąża za palcem. */
  function wskaz(i) {
    kursor = Math.max(0, Math.min(dane.godziny.length - 1, i));
    const T = dane.godziny.length, o = okres(), ms = dane.godziny[kursor];
    okno.style.setProperty('--k', kursor / T);
    okno.style.setProperty('--x', proc((kursor + 0.5 - o.od) / (o.do - o.od)));
    const w = odpowiedz(dane, kursor);
    obraz.pokaz({ ms: ms + GODZ / 2, lat: miejsce.lat, lon: miejsce.lon, ...pogoda(dane, kursor, w) });
    czas.textContent = `${kursor === dane.teraz ? 'Teraz, ' : ''}${nazwaDnia(ms)}, ${godzina(ms)}`;
    glowne.textContent = w.glowne;
    drugie.textContent = w.drugie.replace(/(\d) (mm|cm)/g, '$1\u00a0$2');
    temp.textContent = w.temp ?? '';
    dymek.textContent = godzina(ms);
    siatka.setAttribute('aria-valuenow', kursor);
    siatka.setAttribute('aria-valuetext', `${czas.textContent}. ${w.glowne}. ${w.drugie}`);
    zywe[0].textContent = w.s.z ? `${w.s.ile} z ${w.s.z}` : '';
    dane.rzedy.forEach((r, n) => {
      const g = r.godziny[kursor], z = zywe[n + 1];
      const znak = g ? niebo(g) : '';
      if (z.dataset.znak !== znak) { z.dataset.znak = znak; z.firstChild.replaceChildren(...(znak ? [ikona(znak)] : [])); }
      z.children[1].textContent = g ? stopnie(g.temp) : '';
      z.children[2].textContent = g ? ilosc(g) || 'nie pada' : 'nie sięga';
      z.classList.toggle('mokro', pada(g));
    });
  }

  function slupek(i, wys, klasa, tytulSlupka, deszczu) {
    const T = dane.godziny.length;
    return el(`i.por-slupek.${klasa}`, { title: tytulSlupka, style: `left:${proc(i / T)};width:${proc(1 / T)};height:${wys.toFixed(1)}%;--i:${i}${deszczu == null ? '' : `;--deszczu:${proc(deszczu)}`}` });
  }

  function rzad(nazwa, opis, zywy, slupki, etykietyDni, etykietyGodzin, koniec) {
    const T = dane.godziny.length;
    zywe.push(zywy);
    return el('div.por-rzad', {},
      el('div.por-opis', {}, el('div', {}, el('b', {}, nazwa), el('small', {}, opis)), zywy),
      el('div.por-tor', {}, el('div.por-wnetrze', {},
        el('div.por-bylo', { style: `width:${proc(dane.teraz / T)}` }),
        koniec < T && el('div.por-koniec', { style: `left:${proc(koniec / T)}` }, T - koniec >= 24 && el('span', {}, 'dalej brak prognozy')),
        el('div.por-kursor', { style: `width:${proc(1 / T)}` }),
        dane.dni.map((d, n) => el('div.por-dzien', { style: `left:${proc(d.od / T)};width:${proc((d.do - d.od) / T)}` }, etykietyDni[n])),
        etykietyGodzin.map(([i, tresc]) => el('div.por-godz', { style: `left:${proc(i / T)};width:${proc(3 / T)}` }, tresc)),
        el('div.por-slupki', {}, slupki))));
  }

  function narysuj() {
    const T = dane.godziny.length;
    const co3 = dane.dni.flatMap((d) => Array.from({ length: Math.ceil((d.do - d.od) / 3) }, (_, i) => d.od + i * 3));
    // Noc lekko przyciemniamy, żeby od razu było widać, gdzie dzień.
    const wzor = dane.godziny.map((_, i) => dane.rzedy.map((r) => r.godziny[i]).find(Boolean));
    const pasy = wzor.map((g, i) => `${g && !g.dzien ? 'var(--noc)' : 'transparent'} ${proc(i / T)} ${proc((i + 1) / T)}`);
    okno.style.setProperty('--pasy', `linear-gradient(90deg, ${pasy.join()})`);
    zywe = [];

    const wszystkie = dane.godziny.map((_, i) => zgoda(dane, i));
    const zgodaDni = dane.dni.map((d) => {
      const sumy = dane.rzedy.map((r) => sumaDnia(r, d)).filter(Boolean);
      const mokre = sumy.filter((s) => s.deszcz + s.snieg / 0.7 >= 0.2).length;
      return sumy.length ? [el('b', {}, mokre ? `${mokre} z ${sumy.length}` : 'nie pada')] : [];
    });
    const rzedy = [rzad('Razem', 'ile prognoz mówi, że pada', el('div.por-zywe.por-zgoda'),
      wszystkie.flatMap((s, i) => (s.ile ? [slupek(i, (100 * s.ile) / s.z, s.deszczu > 0.95 ? 'deszcz' : s.deszczu < 0.05 ? 'snieg' : 'mieszany', `${s.ile} z ${s.z}`, s.deszczu)] : [])),
      zgodaDni, co3.filter((i) => wszystkie[i].z).map((i) => [i, `${wszystkie[i].ile}/${wszystkie[i].z}`]), T)];
    for (const r of dane.rzedy) {
      const ostatnia = r.godziny.findLastIndex(Boolean) + 1;
      rzedy.push(rzad(r.nazwa, r.opis, el('div.por-zywe', {}, el('span.por-znak'), el('b'), el('span.por-ile')),
        r.godziny.flatMap((g, i) => (pada(g)
          ? [slupek(i, wysokosc(g.opad), g.snieg > 0 ? (g.deszcz > 0 ? 'mieszany' : 'snieg') : 'deszcz', `${godzina(g.ms)}: ${ilosc(g)}`, g.deszcz / g.opad)] : [])),
        dane.dni.map((d) => {
          const s = sumaDnia(r, d);
          if (!s) return [];
          const ile = ilosc(s).split(' + ').filter(Boolean);
          return [ile.length ? ile.map((t) => el('b', {}, t)) : el('span', {}, 'nie pada'), el('small', {}, `${stopnie(s.tMin)} do ${stopnie(s.tMax)}`)].flat();
        }),
        co3.filter((i) => r.godziny[i]).map((i) => [i, [ikona(niebo(r.godziny[i])), stopnie(r.godziny[i].temp)]]),
        ostatnia));
    }
    siatka.replaceChildren(...rzedy);
    siatka.setAttribute('aria-valuemin', 0);
    siatka.setAttribute('aria-valuemax', T - 1);
    os.replaceChildren(...co3.map((i) => {
      const g = +godzina(dane.godziny[i]).slice(0, 2);
      return el(g === 12 ? 'span.poludnie' : 'span', { style: `left:${proc(i / T)};width:${proc(1 / T)}` }, String(g));
    }));
    zakladki.replaceChildren(...dane.dni.map((d, n) => el('button', { type: 'button', 'aria-label': `Przybliż: ${nazwaDnia(d.ms)}`, onclick: () => przybliz(n) },
      el('span.dlugi', {}, `${n ? zGory(nazwaDnia(d.ms).split(',')[0]) : 'Dziś'} ${numerDnia(d.ms)}`),
      el('span.krotki', {}, n ? `${krotkiDzien.format(d.ms).replace('.', '')} ${numerDnia(d.ms)}` : 'dziś'))));
  }

  // --- Obsługa: mysz prowadzi kursor sama, palcem trzeba przeciągnąć, na klawiaturze strzałki ---
  function zMyszy(e) {
    const tor = siatka.querySelector('.por-tor')?.getBoundingClientRect();
    if (!tor || e.clientX < tor.left - 12 || e.clientX > tor.right + 12) return;
    const o = okres();
    const i = o.od + Math.floor(((e.clientX - tor.left) / tor.width) * (o.do - o.od));
    const w = Math.max(o.od, Math.min(o.do - 1, i));
    if (w !== kursor) wskaz(w);
  }
  siatka.addEventListener('pointermove', zMyszy);
  siatka.addEventListener('pointerdown', zMyszy);
  // Dwuklik w wykres przybliża dzień pod kursorem, tak jak na mapie.
  siatka.addEventListener('dblclick', () => przybliz(dzien == null ? dane.dni.findIndex((d) => kursor >= d.od && kursor < d.do) : null));
  siatka.addEventListener('keydown', (e) => {
    const skok = { ArrowRight: 1, ArrowLeft: -1, PageDown: 24, PageUp: -24 }[e.key];
    if (e.key === 'Enter') { siatka.dispatchEvent(new Event('dblclick')); return; }
    if (!skok) return;
    e.preventDefault();
    const i = Math.max(0, Math.min(dane.godziny.length - 1, kursor + skok));
    if (dzien != null) { dzien = dane.dni.findIndex((d) => i >= d.od && i < d.do); ustawOkno(); }
    wskaz(i);
  });

  // „Wstecz” w telefonie ma zamknąć porównanie, a nie całą stronę.
  if (history.state?.porownanie) history.replaceState(null, '');
  addEventListener('popstate', () => { if (okno.open) okno.close(); });
  okno.addEventListener('close', () => { if (history.state?.porownanie) history.back(); });

  function dane_(zrodla, teraz, cel) {
    const ms = dane?.godziny[kursor];
    miejsce = cel;
    dane = przygotuj(zrodla, teraz);
    const i = ms == null ? -1 : dane.godziny.indexOf(ms);
    tytul.replaceChildren('Porównanie', el('span.dlugi', {}, ' prognoz'), `: ${miejsce.nazwa}`);
    narysuj();
    ustawOkno();
    wskaz(i < 0 ? dane.teraz : i);
  }
  return {
    /** dzienMs: od razu przybliża ten dzień. */
    otworz(zrodla, teraz, cel, dzienMs) {
      dane = null; dzien = null;
      dane_(zrodla, teraz, cel);
      if (dzienMs != null) przybliz(dane.dni.findIndex((d) => d.d === dataDnia(dzienMs)));
      okno.classList.add('wchodzi');
      setTimeout(() => okno.classList.remove('wchodzi'), 900);
      okno.showModal();
      siatka.focus({ preventScroll: true }); // od razu działają strzałki
      okno.scrollTop = 0;
      history.pushState({ porownanie: true }, '');
    },
    /** Nowe prognozy przy otwartym oknie: zostajemy przy tej samej godzinie i przybliżeniu. */
    odswiez(zrodla, teraz, cel) { if (okno.open) dane_(zrodla, teraz, cel); },
    przemaluj: () => obraz.przemaluj(),
  };
}
