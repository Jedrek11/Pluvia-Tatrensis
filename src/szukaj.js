// Wyszukiwarka miejsc: podpowiada w trakcie pisania miasta, wsie i szczyty z mapy.
import { el, liczba } from './pomoc.js';
import { wSiatce } from './radar/siatka.js';

const KRAJE = { PL: 'Polska', SK: 'Słowacja', CZ: 'Czechy', DE: 'Niemcy', UA: 'Ukraina', AT: 'Austria', HU: 'Węgry' };
const bezOgonkow = (s) => s.toLocaleLowerCase('pl').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ł', 'l');

function opis(r) {
  const szczyt = /^(MT|MTS|PK|PKS|PASS|HLL|RDGE)$/.test(r.feature_code);
  const gdzie = [r.admin3 !== r.name && r.admin3, r.admin2?.replace(/^Powiat /, 'powiat ').replace(/^Okres /, 'okres ')].filter(Boolean)[0];
  return [szczyt && 'szczyt', r.elevation > 0 && `${liczba(r.elevation, 0)} m`, gdzie, KRAJE[r.country_code]].filter(Boolean).join(', ');
}

async function znajdz(tekst, signal) {
  const q = new URLSearchParams({ name: tekst, count: 20, language: 'pl' });
  const o = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${q}`, { signal });
  if (!o.ok) throw new Error(`szukanie ${o.status}`);
  const { results = [] } = await o.json();
  const nasz = (r) => (r.country_code === 'PL' || r.country_code === 'SK' ? 0 : 1);
  return results.filter((r) => KRAJE[r.country_code] && wSiatce(r.longitude, r.latitude)).sort((a, b) => nasz(a) - nasz(b))
    .map((r) => ({ nazwa: r.name, lat: r.latitude, lon: r.longitude, opis: opis(r) }));
}

export function stworzSzukanie(pole, lista, { znane, naWybor }) {
  let wyniki = [], zaznaczony = -1, budzik = 0, anuluj = new AbortController();

  function pokaz(nowe, pusto) {
    wyniki = nowe; zaznaczony = nowe.length ? 0 : -1;
    lista.replaceChildren(...nowe.map((r, i) => el('li', {
      role: 'option', id: `wynik-${i}`, onpointerdown: (e) => { e.preventDefault(); wybierz(i); },
    }, el('b', {}, r.nazwa), r.opis && el('span', {}, r.opis))), ...(pusto ? [el('li.pusto', {}, pusto)] : []));
    lista.hidden = !nowe.length && !pusto;
    pole.setAttribute('aria-expanded', !lista.hidden);
    zaznacz(zaznaczony);
  }
  function zaznacz(i) {
    zaznaczony = i;
    [...lista.children].forEach((li, n) => li.setAttribute('aria-selected', n === i));
    if (i >= 0) { pole.setAttribute('aria-activedescendant', `wynik-${i}`); lista.children[i].scrollIntoView({ block: 'nearest' }); }
    else pole.removeAttribute('aria-activedescendant');
  }
  function wybierz(i) {
    const r = wyniki[i];
    if (!r) return;
    pole.value = ''; pokaz([]); pole.blur();
    naWybor({ nazwa: r.nazwa, lat: r.lat, lon: r.lon });
  }
  async function szukaj() {
    const t = pole.value.trim();
    anuluj.abort(); anuluj = new AbortController();
    if (t.length < 2) return pokaz([]);
    const swoje = znane().filter((m) => bezOgonkow(m.nazwa).startsWith(bezOgonkow(t))).map((m) => ({ ...m, opis: '' })).slice(0, 4);
    pokaz(swoje);
    const { signal } = anuluj;
    try {
      const inne = await znajdz(t, signal);
      const razem = [...swoje, ...inne.filter((r) => !swoje.some((s) => Math.hypot(s.lat - r.lat, s.lon - r.lon) < 0.02))].slice(0, 7);
      pokaz(razem, razem.length ? '' : `Nie ma tu miejsca „${t}”.`);
    } catch { if (!signal.aborted) pokaz(swoje, swoje.length ? '' : 'Wyszukiwarka nie odpowiada. Kliknij miejsce na mapie.'); }
  }

  pole.addEventListener('input', () => { clearTimeout(budzik); budzik = setTimeout(szukaj, 220); });
  pole.addEventListener('focus', () => { if (pole.value) szukaj(); });
  pole.addEventListener('blur', () => { lista.hidden = true; pole.setAttribute('aria-expanded', false); });
  pole.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { pole.value = ''; pokaz([]); }
    else if (e.key === 'Enter') { e.preventDefault(); wybierz(zaznaczony); }
    else if (['ArrowDown', 'ArrowUp'].includes(e.key) && wyniki.length) {
      e.preventDefault();
      zaznacz((zaznaczony + (e.key === 'ArrowDown' ? 1 : -1) + wyniki.length) % wyniki.length);
    }
  });
}
