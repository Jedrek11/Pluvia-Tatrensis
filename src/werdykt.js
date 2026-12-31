// Zamienia liczby na odpowiedź: będzie padać czy nie. Bez dostępu do strony, więc łatwo to sprawdzić osobno.
import { godzina, odlegloscKm, stopnie, MIN } from './pomoc.js';
import { rodzajGodziny, rodzajOpadu, zWody } from './opad.js';
import { glosy, ZGODA } from './gory.js';
import { PROG } from './radar/siatka.js';

const PADA = 0.45; // od tej szansy mówimy, że będzie padać
const MOZE = 0.15;

const zGory = (s) => s[0].toUpperCase() + s.slice(1);
const naDziesiatki = (p) => (p < 0.05 ? 'poniżej 5%' : `ok. ${Math.round(p * 10) * 10}%`);

const WAZNY = 100 * MIN; // starszy pomiar nie mówi już nic o tym, co jest teraz
/** Najbliższa stacja, która naprawdę mierzy opad, najbliższa z temperaturą i najbliższa z wiatrem. */
export function najblizszeStacje(cel, stacje, teraz = 0) {
  const blisko = stacje.map((s) => ({ ...s, km: odlegloscKm(cel, s) })).sort((a, b) => a.km - b.km);
  const opad = blisko.find((s) => s.opad !== null && s.opadMs > teraz - WAZNY);
  const temp = blisko.find((s) => s.temp !== null && s.tempMs > teraz - WAZNY);
  const wiatr = blisko.find((s) => s.porywy != null && s.porywyMs > teraz - WAZNY);
  return { opad: opad?.km < 15 ? opad : null, temp: temp?.km < 15 ? temp : null, wiatr: wiatr?.km < 8 ? wiatr : null };
}

const wGodzinie = (z, ms) => z?.godziny.find((x) => x.ms <= ms && ms < x.ms + 60 * MIN);
export const rodzajWCzasie = (zrodlo, ms) => rodzajGodziny(wGodzinie(zrodlo, ms));
export const glosyModeli = (zrodla, ms) => glosy(zrodla.map((z) => wGodzinie(z, ms)?.opad));
/** Opad (mm/h), co do którego zgadza się większość modeli, albo 0. */
export function opadZModeli(zrodla, ms) {
  const { udzial, mm } = glosyModeli(zrodla, ms);
  return udzial >= ZGODA && mm >= 0.1 ? mm : 0;
}

export function werdykt({ sloty, srodek, teraz, zrodlo, zrodla = [], bezModeli = false, stacje, radarDziala }) {
  const g = (ms) => wGodzinie(zrodlo, ms);
  const obecna = g(teraz);
  const co = rodzajGodziny(obecna);
  const naprzod = sloty.slice(srodek).map((s, i) => ({ ms: teraz + i * 5 * MIN, szansa: s?.punkt?.szansa, bajt: s?.punkt?.bajt }))
    .filter((s) => s.szansa !== undefined);

  // W górach radar ma martwe pola, więc jego „sucho” porównujemy z modelami na tę samą godzinę.
  const mokreModele = zrodla.filter((z) => [teraz, teraz + 59 * MIN].some((ms) => wGodzinie(z, ms)?.opad >= 0.1)).length;
  const zgodaModeli = zrodla.length ? mokreModele / zrodla.length : 0;

  const st = stacje?.opad;
  const stacjaMokra = st && st.km < 4 && st.pada && teraz - st.opadMs < 35 * MIN;

  let stan, glowne, drugie, krotko, koniecMs = null;
  if (naprzod.length < 6) {
    if (!obecna) return { stan: 'czeka', krotko: '…', glowne: radarDziala ? 'Sprawdzam radar' : 'Brak danych', drugie: radarDziala ? 'Zaraz będzie odpowiedź.' : 'Radar i prognozy nie odpowiadają. Spróbuj za kilka minut.' };
    const za = g(teraz + 60 * MIN);
    const mokro = obecna.opad >= 0.1 || za?.opad >= 0.1;
    stan = mokro ? 'pada' : 'sucho';
    krotko = mokro ? `może padać ${co}` : 'raczej nie pada';
    glowne = mokro ? `Może padać ${co}` : 'Raczej nie będzie padać';
    drugie = 'Nie mamy tu teraz obrazu z radaru, więc to sama prognoza.';
  } else {
    const do_ = godzina(naprzod.at(-1).ms);
    const teraz0 = naprzod[0];
    const najwieksza = Math.max(...naprzod.map((s) => s.szansa));
    const radarMokry = teraz0.bajt >= PROG && teraz0.szansa >= 0.4;
    if (radarMokry) {
      stan = 'pada';
      glowne = `Pada ${co}`;
      const koniec = naprzod.findIndex((s, i) => i > 0 && naprzod.slice(i).every((x) => x.szansa < 0.35));
      if (koniec > 0) koniecMs = naprzod[koniec].ms;
      drugie = koniec > 0 ? `Powinno przestać ok. ${godzina(naprzod[koniec].ms)}.` : `Potrwa co najmniej do ${do_}.`;
    } else if (stacjaMokra) {
      stan = 'pada';
      glowne = `Pada ${co}`;
      drugie = `Tak mówi stacja pogodowa ${nazwaStacji(st.nazwa)}. Na radarze tego nie widać, bo zasłaniają go góry albo pada za słabo.`;
    } else {
      const start = naprzod.find((s) => s.szansa >= PADA);
      if (start) {
        const min = Math.round((start.ms - teraz) / MIN);
        stan = 'pada';
        krotko = `${co} ok. ${godzina(start.ms)}`;
        glowne = min < 5 ? `Zaraz zacznie padać` : `Zacznie padać ok. ${godzina(start.ms)}`;
        drugie = `${zGory(co)}${min < 5 ? '' : ` za jakieś ${min} min`}, szansa ${naDziesiatki(najwieksza)}.`;
      } else if (zgodaModeli >= 0.3) { // progi sprawdzone na stacjach, patrz gory.js
        stan = 'moze';
        const wiekszosc = zgodaModeli >= ZGODA;
        krotko = wiekszosc ? `może padać ${co}` : 'raczej nie pada';
        glowne = wiekszosc ? `Może padać ${co}` : 'Raczej nie będzie padać';
        drugie = `Na radarze nic nie ma, ale według ${mokreModele} z ${zrodla.length} prognoz do ${do_} może padać ${co}.`;
      } else if (najwieksza >= MOZE) {
        stan = 'moze';
        krotko = 'raczej nie pada';
        glowne = 'Raczej nie będzie padać';
        drugie = `Szansa na ${co} do ${do_}: ${naDziesiatki(najwieksza)}.`;
      } else if (bezModeli) { // sam radar w górach nie wystarczy, żeby coś obiecać
        stan = 'czeka';
        krotko = 'na radarze nic nie ma';
        glowne = 'Na radarze nic nie ma';
        drugie = 'Prognoza dla tego miejsca jeszcze się nie wczytała.';
      } else {
        stan = 'sucho';
        krotko = `do ${do_} nie pada`;
        glowne = 'Nie będzie padać';
        drugie = `Do ${do_} nie powinno padać. Szansa, że jednak popada: ${naDziesiatki(najwieksza)}.`;
      }
    }
  }
  return { stan, glowne, drugie, krotko: krotko ?? `pada ${co}`, pozniej: stan === 'pada' ? kiedyKoniec(zrodlo, teraz, koniecMs) : pozniej(zrodlo, teraz), stacja: opisStacji(stacje, co) };
}

function pozniej(zrodlo, teraz) {
  if (!zrodlo) return null;
  const od = teraz + 60 * MIN;
  const dalej = zrodlo.godziny.filter((x) => x.ms >= od && x.ms < od + 24 * 60 * MIN);
  if (!dalej.length) return null;
  const m = dalej.find((x) => x.opad >= 0.1);
  if (!m) return 'Potem przez całą dobę nie powinno padać.';
  const jutro = new Date(m.ms).toDateString() !== new Date(teraz).toDateString();
  return `${zGory(rodzajGodziny(m))} zapowiada się ${jutro ? 'jutro ' : ''}ok. ${godzina(m.ms)}.`;
}

/** Gdy pada albo zaraz zacznie, ważniejszy jest koniec. Jeśli podał go już radar, dodajemy tylko to, co byłoby potem. */
function kiedyKoniec(zrodlo, teraz, zRadaru) {
  if (!zrodlo) return null;
  const dalej = zrodlo.godziny.filter((x) => x.ms > teraz - 60 * MIN && x.ms < teraz + 24 * 60 * MIN);
  const mokra = dalej.slice(0, 3).findIndex((x) => x.opad >= 0.1);
  if (mokra < 0) return zRadaru ? null : 'W prognozie tego nie ma, więc może szybko przejść.';
  const sucha = dalej.slice(mokra).find((x) => x.opad < 0.1);
  if (zRadaru) return !sucha ? 'Potem może jeszcze padać, nawet przez całą dobę.' : sucha.ms > zRadaru + 30 * MIN ? `Potem może jeszcze popadać, nawet do ${godzina(sucha.ms)}.` : null;
  return sucha ? `Przestanie pewnie ok. ${godzina(sucha.ms)}.` : 'Może padać przez całą dobę.';
}

/** IMGW pisze nazwy wielkimi literami; słowackie mają już właściwą pisownię. */
export const nazwaStacji = (n) => n !== n.toLocaleUpperCase('pl') ? n
  : n.toLocaleLowerCase('pl').replace(/(^|[\s-])\p{L}/gu, (l) => l.toLocaleUpperCase('pl'));

function opisStacji(stacje, co) {
  const { opad: o, temp: t, wiatr: w } = stacje ?? {};
  // Deszcz, temperaturę i wiatr mierzą czasem różne stacje, więc każda dostaje własne zdanie.
  const zdania = new Map();
  const dopisz = (s, tekst) => { if (!zdania.has(s.nazwa)) zdania.set(s.nazwa, { s, czesci: [] }); zdania.get(s.nazwa).czesci.push(tekst); };
  if (o) {
    const padalo = o.temp == null ? co : rodzajOpadu(o.temp);
    dopisz(o, `o ${godzina(o.opadMs)} ${o.opad >= 0.05 ? `padał ${padalo}, ${zWody(o.opad, padalo)} w ${o.minuty} min` : !o.pada ? 'nie padało' : padalo === 'śnieg' ? 'lekko prószyło' : 'lekko kropiło'}`);
  }
  if (t && (!o || t.nazwa === o.nazwa || t.km < 8)) dopisz(t, `${stopnie(t.temp)}C o ${godzina(t.tempMs)}`);
  if (w) dopisz(w, `wiatr do ${w.porywy} km/h`);
  if (!zdania.size) return null;
  const gdzie = (s) => (s.km < 1.5 ? 'na miejscu' : `${Math.round(s.km)} km stąd (${nazwaStacji(s.nazwa)})`);
  return `${[...zdania.values()].sort((a, b) => a.s.km - b.s.km).map(({ s, czesci }) => `Zmierzone ${gdzie(s)}: ${czesci.join(', ')}`).join('. ')}.`;
}
