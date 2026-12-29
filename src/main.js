import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import './style.css';
import Pracownik from './radar/pracownik.js?worker';
import { stworzMape } from './mapa.js';
import { stworzOs, SRODEK } from './os-czasu.js';
import { prognozy } from './zrodla.js';
import { werdykt, najblizszeStacje, rodzajWCzasie, opadZModeli } from './werdykt.js';
import { pokazWerdykt, pokazZrodla, pokazGodziny } from './panel.js';
import { przygotujSnieg, rodzajNaMapie, sniegMozliwy } from './snieg.js';
import { przygotujGory, opadWGorach, wGorach } from './gory.js';
import { stworzPorownanie } from './porownanie.js';
import { doPiksela, wSiatce } from './radar/siatka.js';
import { wPunkcie } from './radar/nowcast.js';
import { el, liczba, godzina, odlegloscKm, MIN } from './pomoc.js';

const KROK = 5 * MIN;
const $ = (id) => document.getElementById(id);
const MIEJSCA = [
  { nazwa: 'Zakopane', lat: 49.2992, lon: 19.9496 },
  { nazwa: 'Gubałówka', lat: 49.3067, lon: 19.9367 },
  { nazwa: 'Kasprowy Wierch', lat: 49.2317, lon: 19.9817 },
  { nazwa: 'Morskie Oko', lat: 49.2013, lon: 20.0713 },
  { nazwa: 'Dolina Chochołowska', lat: 49.2363, lon: 19.7877 },
  { nazwa: 'Szczyrbskie Jezioro', lat: 49.1194, lon: 20.0633, kraj: 'sk' },
  { nazwa: 'Stary Smokowiec', lat: 49.1390, lon: 20.2215, kraj: 'sk' },
  { nazwa: 'Łomnica', lat: 49.1953, lon: 20.2131, kraj: 'sk' },
  { nazwa: 'Zuberzec', lat: 49.2590, lon: 19.6130, kraj: 'sk' },
];
const terazSlot = () => Math.floor(Date.now() / KROK) * KROK;

const stan = {
  cel: MIEJSCA[0],
  teraz: terazSlot(),
  klatki: new Map(), // ms -> {mapa, prognoza, naprzod}
  T: null, // czas ostatniego pomiaru radaru
  radarDziala: true,
  slowacja: true, // czy ostatnia mapa zawiera słowacki radar
  zrodla: [],
  wybrane: localStorage.getItem('pluvia-zrodlo') ?? 'chmi_aladin_central_europe_2km',
  stacje: [],
};

const mapa = stworzMape($('mapa'), { cel: stan.cel, naCel: (c) => ustawCel(c) });
const os = stworzOs($('czas'), { naZmiane: (ms) => pokazMape(ms) });
function pokazMape(ms) { os.pokazModele(mapa.pokazDeszcz(stan.klatki.get(ms)?.mapa, rodzajNaMapie(ms), opadWGorach(ms))); }

const porownanie = stworzPorownanie($('porownanie'));
const doPorownania = () => [stan.zrodla, stan.teraz, stan.cel.nazwa ?? 'wybrane miejsce'];

// --- Radar ---
const pracownik = new Pracownik();
pracownik.onmessage = ({ data: d }) => {
  if (d.typ === 'klatka') {
    const jest = stan.klatki.get(d.ms);
    if (d.prognoza && jest && !jest.prognoza) return; // pomiar jest ważniejszy niż prognoza
    stan.klatki.set(d.ms, d);
    zaplanuj();
    if (d.ms === os.wybrany()) pokazMape(d.ms);
  } else if (d.typ === 'blad') {
    stan.radarDziala = false;
    rysuj();
  } else {
    stan.T = d.T;
    stan.slowacja = d.slowacja;
    stan.radarDziala = true;
    rysuj();
  }
};

// Gdy wątek radaru w ogóle się nie uruchomi, mówimy o tym zamiast wczytywać bez końca.
pracownik.onerror = (e) => { console.error('radar', e.message); stan.radarDziala = false; rysuj(); };

let zaplanowane = false;
function zaplanuj() {
  if (zaplanowane) return;
  zaplanowane = true;
  requestAnimationFrame(() => { zaplanowane = false; rysuj(); });
}

/** Szansę lekko obniżamy z czasem: na archiwalnych mapach prognoza na +60 min była zbyt pewna siebie. */
function wCelu(klatka) {
  if (!klatka || !wSiatce(stan.cel.lon, stan.cel.lat)) return null;
  const naprzod = klatka.prognoza ? klatka.naprzod : 0;
  const p = wPunkcie(klatka.mapa, ...doPiksela(stan.cel.lon, stan.cel.lat), naprzod);
  return p && { bajt: p.bajt, szansa: p.szansa * (1 - 0.2 * Math.min(1, naprzod / 60)) };
}

function rysuj() {
  const zrodlo = stan.zrodla.find((z) => z.id === stan.wybrane) ?? stan.zrodla[0];
  const gory = wGorach(stan.cel.lon, stan.cel.lat);
  const sloty = Array.from({ length: 25 }, (_, i) => {
    const ms = stan.teraz + (i - SRODEK) * KROK, k = stan.klatki.get(ms);
    return k ? { prognoza: k.prognoza, punkt: wCelu(k), co: rodzajWCzasie(zrodlo, ms), gory, model: gory ? opadZModeli(stan.zrodla, ms) : 0 } : null;
  });
  os.dane(stan.teraz, sloty);
  const w = werdykt({
    sloty, srodek: SRODEK, teraz: stan.teraz, zrodlo, radarDziala: stan.radarDziala,
    stacje: najblizszeStacje(stan.cel, stan.stacje), zrodla: stan.zrodla,
  });
  pokazWerdykt($('werdykt'), w);
  mapa.podpisz(`${stan.cel.nazwa ?? 'Wybrane miejsce'}: ${w.krotko}`);
  const spoznienie = stan.T ? (Date.now() - stan.T) / MIN : 0;
  $('stan-radaru').textContent = !stan.radarDziala ? 'Radar nie odpowiada. Próbuję co minutę.'
    : !stan.T ? '' : spoznienie > 25 ? `Uwaga: ostatnia mapa radaru jest z ${godzina(stan.T)}.` : `Ostatni pomiar radaru: ${godzina(stan.T)}${stan.slowacja ? '' : ', bez słowackiego'}`;
}

// --- Cel na mapie ---
let anuluj = new AbortController();
async function ustawCel(c, najedz = false) {
  const znane = c.nazwa ? c : MIEJSCA.find((m) => odlegloscKm(m, c) < 0.4);
  stan.cel = znane ? { ...znane, lat: c.lat, lon: c.lon } : c;
  mapa.ustawCel(stan.cel, najedz);
  document.querySelectorAll('#miejsca button').forEach((b) => b.setAttribute('aria-pressed', b.textContent === stan.cel.nazwa));
  opiszCel();
  rysuj();
  anuluj.abort();
  anuluj = new AbortController();
  const { signal } = anuluj;
  if (!stan.cel.nazwa) nazwij(stan.cel, signal);
  await wczytajPrognozy(signal);
}

function opiszCel() {
  const { nazwa, lat, lon, wysokosc } = stan.cel;
  $('miejsce').textContent = nazwa ?? 'Wybrane miejsce';
  $('polozenie').textContent = `${wysokosc != null ? `${liczba(wysokosc, 0)} m n.p.m., ` : ''}${liczba(lat, 3)}° N, ${liczba(lon, 3)}° E`;
}

async function nazwij(cel, signal) {
  try {
    const q = new URLSearchParams({ format: 'jsonv2', lat: cel.lat.toFixed(4), lon: cel.lon.toFixed(4), zoom: 13, 'accept-language': 'pl' });
    const o = await fetch(`https://nominatim.openstreetmap.org/reverse?${q}`, { signal });
    const { address: a = {}, name } = await o.json();
    const nazwa = a.village ?? a.town ?? a.city ?? a.hamlet ?? a.suburb ?? a.municipality ?? name;
    if (nazwa && stan.cel === cel) { cel.nazwa = nazwa; opiszCel(); rysuj(); }
  } catch { /* bez nazwy też działa: zostają współrzędne */ }
}

async function wczytajPrognozy(signal) {
  const cel = stan.cel;
  document.body.classList.add('wczytuje');
  try {
    const { zrodla, wysokosc } = await prognozy(cel, signal);
    stan.zrodla = zrodla;
    cel.wysokosc = wysokosc;
    $('blad-prognozy').hidden = true;
    opiszCel();
    rysujPrognoze();
    rysuj();
  } catch (e) {
    if (signal.aborted) return;
    console.error(e);
    $('blad-prognozy').hidden = false;
  }
  document.body.classList.remove('wczytuje');
}

function rysujPrognoze() {
  if (!stan.zrodla.length) return;
  const z = stan.zrodla.find((x) => x.id === stan.wybrane) ?? stan.zrodla[0];
  pokazZrodla($('zrodla'), stan.zrodla, z.id, stan.teraz, (id) => {
    stan.wybrane = id;
    localStorage.setItem('pluvia-zrodlo', id);
    pokazGodziny($('godziny'), stan.zrodla.find((x) => x.id === id), stan.teraz);
    $('ktore-zrodlo').textContent = stan.zrodla.find((x) => x.id === id).nazwa;
    rysuj();
  });
  pokazGodziny($('godziny'), z, stan.teraz);
  $('ktore-zrodlo').textContent = z.nazwa;
  $('otworz-porownanie').disabled = false;
  porownanie.odswiez(...doPorownania());
}

async function wczytajStacje() {
  try {
    const o = await fetch('/api/stacje');
    if (o.ok) { stan.stacje = await o.json(); rysuj(); }
  } catch { /* stacje są dodatkiem */ }
}

/** Bez tych danych mapa działa dalej, tylko nie rysuje płatków ani kropel. */
async function wczytajSnieg() {
  try {
    const wysokosci = await przygotujSnieg();
    os.pokazSnieg(sniegMozliwy());
    pokazMape(os.wybrany());
    await przygotujGory(wysokosci);
    pokazMape(os.wybrany());
    rysuj();
  } catch (e) { console.error(e); }
}

// --- Start i odświeżanie ---
for (const [kraj, podpis] of [[undefined, 'Polska'], ['sk', 'Słowacja']]) {
  $('miejsca').append(el('div.kraj', { role: 'group', 'aria-label': podpis }, el('span.kraj-nazwa', {}, podpis),
    MIEJSCA.filter((m) => m.kraj === kraj).map((m) => el('button', { type: 'button', onclick: () => ustawCel(m, true) }, m.nazwa))));
}
for (const w of ['tatry', 'polska', 'slowacja']) $(`widok-${w}`).onclick = () => mapa.widok(w);
$('otworz-porownanie').onclick = () => porownanie.otworz(...doPorownania());
$('ponow').onclick = () => wczytajPrognozy(anuluj.signal);

function odswiez() {
  const nowy = terazSlot();
  if (nowy !== stan.teraz) {
    const patrzyNa = (os.wybrany() - stan.teraz) / KROK + SRODEK;
    stan.teraz = nowy;
    for (const ms of stan.klatki.keys()) if (ms < nowy - 65 * MIN) stan.klatki.delete(ms);
    rysuj();
    os.wybierz(patrzyNa);
    wczytajStacje();
    if (nowy % (30 * MIN) === 0) { wczytajPrognozy(anuluj.signal); wczytajSnieg(); } else rysujPrognoze();
  }
  pracownik.postMessage({ teraz: stan.teraz });
}

rysuj();
os.wybierz(SRODEK);
ustawCel(stan.cel);
wczytajStacje();
wczytajSnieg();
odswiez();
setInterval(() => { if (!document.hidden) odswiez(); }, MIN);
document.addEventListener('visibilitychange', () => { if (!document.hidden) odswiez(); });
