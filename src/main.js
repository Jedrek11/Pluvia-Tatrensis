import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/600.css';
import './style.css';
import { motyw, ustawMotyw } from './motyw.js'; // przed resztą, bo wybiera skale barw
import { telefon, ulozTelefon } from './telefon.js';
import { wlaczPraceBezSieci, pokazBrakSieci, zapisano } from './siec.js';
import Pracownik from './radar/pracownik.js?worker';
import { stworzMape } from './mapa.js';
import { stworzOs } from './os-czasu.js';
import { stworzLegende } from './legenda.js';
import { stworzModel } from './model/model.js';
import { odkodujWysokosci, SPADEK } from './model/pola.js';
import { WARSTWY, rodzajZPola, rodzajZTemperatury, slupekOpadu, slupekSumy } from './warstwy.js';
import { prognozy } from './zrodla.js';
import { werdykt, nazwaStacji, najblizszeStacje, rodzajWCzasie, opadZModeli, glosyModeli } from './werdykt.js';
import { pokazWerdykt, pokazZrodla, pokazGodziny } from './panel.js';
import { podsumuj, pokazDni } from './dni.js';
import { przygotujGory, opadWGorach, wGorach } from './gory.js';
import { stworzPorownanie } from './porownanie.js';
import { okolica, wybierz as wybierzOstrzezenia, pokazOstrzezenia, pewnosc } from './ostrzezenia.js';
import { pokazLawiny, stopienSlowacki } from './lawiny.js';
import { pory, pokazPory } from './pora.js';
import { stworzSzukanie } from './szukaj.js';
import { slonce } from './slonce.js';
import { stworzNiebo } from './niebo.js';
import { ikona, rodzaj } from './ikony.js';
import { doPiksela, wSiatce, SZER, PROG, BRAK, NAJDALEJ, dekoduj } from './radar/siatka.js';
import { kolorMm, kolorTemp, kolorWiatru, KOLOR_MODELU } from './radar/kolory.js';
import { wPunkcie } from './radar/nowcast.js';
import { zWody } from './opad.js';
import { el, liczba, godzina, dataDnia, stopnie, odlegloscKm, MIN } from './pomoc.js';

const KROK = 5 * MIN, GODZ = 60 * MIN;
const SRODEK = 12, KLATEK = 25; // oś radaru: godzina wstecz i godzina naprzód
const ALADIN = 'chmi_aladin_central_europe_2km';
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

const zeSchowka = (klucz, zapas) => { try { return JSON.parse(localStorage.getItem(klucz)) ?? zapas; } catch { return zapas; } };
/** Adres z #szerokość/długość wygrywa z ostatnio oglądanym miejscem, a ono z Zakopanem. */
function poczatkowyCel() {
  const m = location.hash.match(/^#(\d{2}\.\d+)\/(\d{2}\.\d+)$/);
  const zapisany = zeSchowka('pluvia-cel', null);
  const dobry = (c) => c && Number.isFinite(c.lat) && Number.isFinite(c.lon) && wSiatce(c.lon, c.lat);
  const zAdresu = m && { lat: +m[1], lon: +m[2] };
  if (dobry(zAdresu)) return dobry(zapisany) && odlegloscKm(zapisany, zAdresu) < 0.1 ? zapisany : zAdresu;
  return dobry(zapisany) ? zapisany : MIEJSCA[0];
}

const stan = {
  cel: poczatkowyCel(),
  teraz: terazSlot(),
  tryb: 'godzina', // albo 'dni'
  warstwa: 'opad',
  klatki: new Map(), // ms -> {mapa, prognoza, naprzod}
  T: null, // czas ostatniego pomiaru radaru
  radarDziala: true,
  slowacja: true, // czy ostatnia mapa zawiera słowacki radar
  zrodla: [],
  wybrane: localStorage.getItem('pluvia-zrodlo') ?? ALADIN,
  stacje: [],
  ostrzezenia: undefined, // { lista, braki, ms }; null, gdy nie udało się pobrać
  lawiny: null,
  okolica: undefined, // powiat celu; null, gdy nie udało się go ustalić
  moje: zeSchowka('pluvia-moje', []),
  wysokosci: null, // teren, bajt = 12 m
  gotowe: new Set(), // godziny modelu pobrane w tle
  pobrano: Date.now(), // z której chwili jest prognoza
  zapis: null, // kiedy zapisano prognozę, jeśli to kopia z pamięci telefonu
  mapaModelu: true, // false, gdy pól modelu nie da się pobrać
};

const mapa = stworzMape($('mapa'), { cel: stan.cel, motyw: motyw(), naCel: (c) => { if (!zamknietoMenu()) ustawCel(c); } });
const model = stworzModel({ naJest: (warstwa, ms) => { stan.gotowe.add(`${warstwa}/${ms}`); zaplanuj(); } });
const legenda = stworzLegende($('legenda'));
const os = stworzOs($('czas'), { naZmiane: () => pokazMape(), naTryb: ustawTryb, naOpis: (o) => { ogladany = o; rysujMini(); } });
const niebo = stworzNiebo($('niebo'));
let ogladany = null, odpowiedz = null; // chwila z suwaka i odpowiedź na „czy będzie padać”
const porownanie = stworzPorownanie($('porownanie'));
const doPorownania = () => [stan.zrodla, stan.teraz, { ...stan.cel, nazwa: stan.cel.nazwa ?? 'wybrane miejsce' }];
const aladin = () => stan.zrodla.find((z) => z.id === ALADIN);
const piksel = ({ lon, lat }) => { const [k, w] = doPiksela(lon, lat).map(Math.round); return w * SZER + k; };

// --- Mapa ---
let zadanie = 0;
const mrozne = new WeakMap(); // czy gdziekolwiek na mapie może padać śnieg
const mrozno = (pole) => { if (!mrozne.has(pole)) mrozne.set(pole, pole.temp.some((t) => t < 20)); return mrozne.get(pole); };

/** Co widać pod myszką na mapie radaru. */
const odczytRadaru = (klatka, rodzaj, gory) => (i) => {
  const co = rodzaj?.(i) ?? 'deszcz', opisz = (bajt) => `${co} ${zWody(dekoduj(bajt), co, ' na godz.')}`;
  if (klatka[i] !== BRAK && klatka[i] >= PROG) return opisz(klatka[i]);
  if (gory) {
    const x = (i % SZER) - gory.k0, y = Math.floor(i / SZER) - gory.w0;
    const bajt = x >= 0 && y >= 0 && x < gory.szer && y < gory.wys ? gory.bajty[y * gory.szer + x] : 0;
    if (bajt >= PROG) return `może padać ${opisz(bajt)}`;
  }
  return klatka[i] === BRAK ? 'tu radar nie sięga' : 'nie pada';
};

/** Chwila na tyle bliska teraźniejszości, że można ją porównać z pomiarami. */
const teraz = (ms) => (stan.tryb === 'dni' ? ms === pelnaGodzina() : Math.abs(ms - stan.teraz) <= 20 * MIN);
/** Pomiary na mapie mają te same barwy co model, więc od razu widać, gdzie model się myli. */
function pomiary(warstwa) {
  const swieze = (kiedy, min) => kiedy && stan.teraz - kiedy < min * MIN;
  const punkt = (s, kolor, wartosc, kiedy) => ({ lat: s.lat, lon: s.lon, kolor, t: `${nazwaStacji(s.nazwa)}: ${wartosc}, zmierzone o ${godzina(kiedy)}` });
  if (warstwa === 'opad' && stan.tryb === 'godzina') {
    return stan.stacje.filter((s) => s.pada && swieze(s.opadMs, 35)).map((s) => punkt(s, kolorMm(Math.max(0.1, (s.opad * 60) / (s.minuty || 10))), s.opad >= 0.05 ? `pada, ${liczba(s.opad)} mm w ${s.minuty} min` : 'lekko pada', s.opadMs));
  }
  if (warstwa === 'wiatr') return stan.stacje.filter((s) => s.porywy != null && swieze(s.porywyMs, 60)).map((s) => punkt(s, kolorWiatru(s.porywy), `wiatr do ${s.porywy} km/h`, s.porywyMs));
  if (warstwa === 'temp') return stan.stacje.filter((s) => s.temp != null && swieze(s.tempMs, 75)).map((s) => punkt(s, kolorTemp(s.temp), `${liczba(s.temp)}°C`.replace('-', '−'), s.tempMs));
  return [];
}

/** Rysuje wybraną warstwę dla chwili z osi czasu. Obietnica kończy się, gdy klatka jest na mapie. */
async function pokazMape() {
  const ms = os.wybrany(), nr = ++zadanie, { warstwa, tryb } = stan;
  if (warstwa === 'opad' && tryb === 'godzina') {
    const temp = model.podReka('temp', ms);
    const klatka = stan.klatki.get(ms)?.mapa, rodzaj = temp && rodzajZTemperatury(temp);
    const wGorach = opadWGorach(ms, stan.zrodla.length ? { lon: stan.cel.lon, lat: stan.cel.lat, ...glosyModeli(stan.zrodla, ms) } : null);
    mapa.odczyt(klatka && odczytRadaru(klatka, rodzaj, wGorach));
    const modele = mapa.pokazOpad(klatka, rodzaj, wGorach);
    const mokre = teraz(ms) ? pomiary('opad') : [];
    mapa.stacje(mokre);
    legenda('opad', { snieg: Boolean(temp && mrozno(temp)), modele, stacje: mokre.length > 0 }, motyw());
    podpiszWartosci(ms, nr);
    return;
  }
  mapa.stacje(teraz(ms) ? pomiary(warstwa) : []);
  if (!model.ma(warstwa, ms)) { mapa.odczyt(null); mapa.pokazOpad(null, null, null); mapa.etykiety(null); return; }
  let pole = model.podReka(warstwa, ms);
  if (!pole) {
    try { pole = await model.pole(warstwa, ms); } catch (e) {
      console.error(e);
      if (nr === zadanie) { mapa.pokazOpad(null, null, null); stan.mapaModelu = false; os.odswiezOpis(); }
      return;
    }
    if (nr !== zadanie) return;
  }
  stan.mapaModelu = true;
  const w = WARSTWY[warstwa];
  mapa.odczyt((i) => w.tekst(pole, i));
  if (warstwa === 'opad') {
    mapa.pokazOpad(pole.mapa, rodzajZPola(pole), null, true);
    const temp = model.podReka('temp', ms);
    legenda('opad', { snieg: !temp || mrozno(temp) }, motyw());
  } else {
    mapa.pokazPole(warstwa, w.pole(pole), w.od, warstwa === 'wiatr' ? pole : null);
    legenda(warstwa, { stacje: teraz(ms) && pomiary(warstwa).length > 0 }, motyw());
  }
  os.odswiezOpis();
  podpiszCel();
  podpiszWartosci(ms, nr);
}

/** Pod nazwami miast i szczytów stoi temperatura, a na mapach wiatru i sumy ich własne liczby. */
async function podpiszWartosci(ms, nr) {
  const warstwa = ['wiatr', 'suma'].includes(stan.warstwa) ? stan.warstwa : 'temp';
  if (!model.ma(warstwa, ms)) return mapa.etykiety(null);
  let pole = model.podReka(warstwa, ms);
  if (!pole) {
    try { pole = await model.pole(warstwa, ms); } catch { return; }
    if (nr !== zadanie) return;
    if (stan.warstwa === 'opad' && stan.tryb === 'godzina') return pokazMape(); // teraz wiadomo też, czy to śnieg
  }
  const { etykieta } = WARSTWY[warstwa], teren = stan.wysokosci;
  mapa.etykiety((i, ele) => (warstwa === 'temp' && ele != null && teren ? stopnie(pole.temp[i] / 10 + SPADEK * (teren[i] * 12 - ele)) : etykieta(pole, i)));
}

// --- Radar ---
const pracownik = new Pracownik();
pracownik.onmessage = ({ data: d }) => {
  if (d.typ === 'klatka') {
    const jest = stan.klatki.get(d.ms);
    if (d.prognoza && jest && !jest.prognoza) return; // pomiar jest ważniejszy niż prognoza
    stan.klatki.set(d.ms, d);
    zaplanuj();
    if (stan.tryb === 'godzina' && stan.warstwa === 'opad' && d.ms === os.wybrany()) pokazMape();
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
  if (naprzod > NAJDALEJ) return null;
  const p = wPunkcie(klatka.mapa, ...doPiksela(stan.cel.lon, stan.cel.lat), naprzod);
  return p && { bajt: p.bajt, szansa: p.szansa * (1 - 0.2 * Math.min(1, naprzod / 60)) };
}

function klatkiRadaru() {
  const zrodlo = wybraneZrodlo(), gory = wGorach(stan.cel.lon, stan.cel.lat);
  return Array.from({ length: KLATEK }, (_, i) => {
    const ms = stan.teraz + (i - SRODEK) * KROK, k = stan.klatki.get(ms);
    return k ? { prognoza: k.prognoza, punkt: wCelu(k), co: rodzajWCzasie(zrodlo, ms), gory, model: gory ? opadZModeli(stan.zrodla, ms) : 0 } : null;
  });
}
/** Tabliczka mówi o tym, co właśnie widać: przy radarze o najbliższej godzinie, a dalej o wybranej chwili. */
let naRadarze = '…';
function podpiszCel() {
  let tekst = naRadarze;
  if (stan.warstwa !== 'opad' || stan.tryb === 'dni') {
    const pole = model.podReka(stan.warstwa, os.wybrany());
    if (pole && wSiatce(stan.cel.lon, stan.cel.lat)) { const w = WARSTWY[stan.warstwa]; tekst = (w.krotko ?? w.tekst)(pole, piksel(stan.cel)); }
  }
  mapa.podpisz(telefon.matches ? tekst : `${stan.cel.nazwa ?? 'Wybrane miejsce'}: ${tekst}`);
}
/** Pasek na dole telefonu: przy „teraz” odpowiedź, a po przesunięciu suwaka to, co będzie o tej porze. */
function rysujMini() {
  if (!ogladany || !odpowiedz) return;
  const { czas, kiedy, co, stan: jak } = ogladany, teraz = stan.warstwa === 'opad' && stan.tryb === 'godzina' && kiedy === 'teraz';
  const stare = stan.zapis && Date.now() - stan.zapis > 20 * MIN && `prognoza z ${dataDnia(stan.zapis) === dataDnia(Date.now()) ? '' : `${dataDnia(stan.zapis).slice(8)}.${dataDnia(stan.zapis).slice(5, 7)}, `}${godzina(stan.zapis)}`;
  $('mini-gdzie').textContent = `${stan.cel.nazwa ?? 'Wybrane miejsce'}, ${stare || (teraz ? `teraz ${czas}` : `${kiedy} ${czas}`)}`;
  const tekst = teraz ? odpowiedz.glowne : co;
  $('mini-co').textContent = tekst[0].toUpperCase() + tekst.slice(1);
  $('mini-co').style.setProperty('--znaki', tekst.length); // długi napis dostaje mniejsze litery, zamiast się ucinać
  $('mini').className = teraz ? odpowiedz.stan : jak ?? 'inne';
  niebo.pokaz(pogodaChwili());
}
/** Pogoda o oglądanej godzinie dla rysunku nieba. Deszcz i śnieg z tego samego miejsca co napis, chmury i wiatr z prognozy. */
function pogodaChwili() {
  const ms = os.wybrany(), g = godzinaAladina(ms) ?? wybraneZrodlo()?.godziny.find((x) => x.ms <= ms && ms < x.ms + GODZ);
  const { mm, co } = ogladany.opad ?? { mm: g?.opad ?? 0, co: g?.snieg > 0 ? (g.deszcz > 0 ? 'deszcz ze śniegiem' : 'śnieg') : 'deszcz' };
  const chmury = g?.chmury ?? (g ? (g.kod <= 1 ? 10 : g.kod === 2 ? 45 : 90) : 60);
  return {
    ms, lat: stan.cel.lat, lon: stan.cel.lon, mm, snieg: co === 'śnieg' ? 1 : co === 'deszcz' ? 0 : 0.5, chmury: mm > 0 ? Math.max(75, chmury) : chmury,
    mgla: g && (g.kod === 45 || g.kod === 48) ? 1 : 0, wiatr: g?.porywy ?? 10, burza: g?.kod >= 95 && mm > 0,
  };
}
const wybraneZrodlo = () => stan.zrodla.find((z) => z.id === stan.wybrane) ?? stan.zrodla[0];

function rysuj() {
  model.sumujOd(pelnaGodzina());
  const klatki = klatkiRadaru();
  const uklad = stan.tryb === 'godzina' ? osRadaru(klatki) : osModelu(), ogladane = os.wybrany();
  // Po pełnej godzinie oś modelu się przesuwa, a my zostajemy przy oglądanej chwili.
  if (os.ustaw(uklad)) os.wybierz(stan.tryb === 'godzina' ? SRODEK : Math.max(0, uklad.ms.indexOf(ogladane)));
  const w = werdykt({
    sloty: klatki, bezModeli: !stan.zrodla.length, srodek: SRODEK, teraz: stan.teraz, zrodlo: wybraneZrodlo(), radarDziala: stan.radarDziala,
    stacje: najblizszeStacje(stan.cel, stan.stacje, stan.teraz), zrodla: stan.zrodla,
  });
  pokazWerdykt($('werdykt'), w);
  odpowiedz = w;
  rysujMini();
  naRadarze = w.krotko;
  podpiszCel();
  const spoznienie = stan.T ? (Date.now() - stan.T) / MIN : 0;
  $('stan-radaru').textContent = !stan.radarDziala ? 'Radar nie działa. Próbuję co minutę.'
    : !stan.T ? '' : spoznienie > 25 ? `Uwaga: dane z ${godzina(stan.T)}` : `Dane z ${godzina(stan.T)}${stan.slowacja ? '' : ', bez Słowacji'}`;
}

// --- Oś czasu: co na niej stoi ---
const pelnaGodzina = () => Math.floor(stan.teraz / GODZ) * GODZ;
const godzinaAladina = (ms) => aladin()?.godziny.find((g) => g.ms <= ms && ms < g.ms + GODZ);
/** Wartość z mapy w celu, gdy klatka modelu już jest. */
function tekstZMapy(ms) {
  if (!stan.mapaModelu) return 'mapa teraz nie działa';
  if (!model.zakres()) return 'wczytuję mapę';
  if (!model.ma(stan.warstwa, ms)) return 'tak daleko prognoza nie sięga';
  if (!wSiatce(stan.cel.lon, stan.cel.lat)) return 'to miejsce jest poza mapą';
  const pole = model.podReka(stan.warstwa, ms);
  if (stan.warstwa === 'suma') {
    if (ms <= pelnaGodzina()) return 'przesuń dalej, żeby zobaczyć, ile spadnie';
    if (pole) return `od teraz: ${WARSTWY.suma.tekst(pole, piksel(stan.cel))}`;
    const godziny = Math.round((ms - pelnaGodzina()) / GODZ);
    return `liczę sumę, ${Array.from({ length: godziny }, (_, i) => stan.gotowe.has(`opad/${pelnaGodzina() + i * GODZ}`)).filter(Boolean).length} z ${godziny} godzin`;
  }
  return pole ? WARSTWY[stan.warstwa].tekst(pole, piksel(stan.cel)) : 'wczytuję mapę';
}

const IKONY_OPADU = { deszcz: 'deszcz', 'deszcz ze śniegiem': 'mieszany', śnieg: 'snieg' };
/** Obrazek na uchwycie suwaka: co pada, a gdy nie pada, to jakie jest niebo. Na innych warstwach znak warstwy. */
function znakChwili(ms, jak, co) {
  if (stan.warstwa !== 'opad') return WARSTWY[stan.warstwa].ikona;
  if (jak === 'czeka') return null;
  if (jak === 'pada' || jak === 'moze') return IKONY_OPADU[co] ?? 'deszcz';
  const g = jak === 'sucho' && godzinaAladina(ms), niebo = g && rodzaj(g.kod, g.dzien);
  return !g ? 'chmury' : ['slonce', 'ksiezyc', 'czesc', 'czescNoc', 'mgla'].includes(niebo) ? niebo : 'chmury';
}
function osRadaru(klatki) {
  const ms = klatki.map((_, i) => stan.teraz + (i - SRODEK) * KROK), opad = stan.warstwa === 'opad';
  const sloty = klatki.map((s, i) => {
    if (!opad) {
      const g = godzinaAladina(ms[i]), slupek = g && WARSTWY[stan.warstwa].slupek(g);
      return slupek && { ...slupek, klasy: `mokry${i > SRODEK ? ' przewidziany' : ''}` };
    }
    if (!s?.punkt) return null;
    const przewidziany = s.prognoza ? ' przewidziany' : '';
    if (s.punkt.bajt >= PROG) return { ...slupekOpadu(dekoduj(s.punkt.bajt)), klasy: `mokry${przewidziany}` };
    if (s.model) return { ...slupekOpadu(s.model), kolor: `rgb(${KOLOR_MODELU})`, klasy: `mokry${przewidziany}` };
    return { klasy: `suchy${przewidziany}` };
  });
  const opis = (i) => {
    const s = klatki[i], min = (i - SRODEK) * 5;
    const wzgledem = min === 0 ? 'teraz' : min < 0 ? `${min === -60 ? '1 h' : `${-min} min`} temu` : `za ${min === 60 ? '1 h' : `${min} min`}`;
    if (!opad) return { czas: godzina(ms[i]), opis: `${wzgledem}, ${tekstZMapy(ms[i])}`, kiedy: wzgledem, co: tekstZMapy(ms[i]), ikona: znakChwili(ms[i]) };
    if (!s && (!stan.radarDziala || (stan.T && ms[i] - stan.T > NAJDALEJ * MIN))) return { czas: godzina(ms[i]), opis: `${wzgledem}, brak świeżych danych z radaru`, kiedy: wzgledem, co: 'brak świeżych danych', stan: 'czeka' };
    // Czas gramatyczny idzie za suwakiem: padało, pada, będzie padać.
    const [nie, tak, moze] = min < 0 ? ['nie padało', 'padał', 'mógł padać'] : min ? ['nie będzie padać', 'będzie padać', 'może padać'] : ['nie pada', 'pada', 'może padać'];
    const pada = !s ? 'wczytuję mapę' : !s.punkt ? 'tu radar nie sięga'
      : s.punkt.bajt >= PROG ? `${tak} ${s.co}, ${zWody(dekoduj(s.punkt.bajt), s.co, ' na godz.')}`
      : s.model ? `${moze} ${s.co}, ${zWody(s.model, s.co, ' na godz.')}`
      : s.gory ? `raczej ${nie}` : nie; // w górach pusty radar to jeszcze nie pewność
    const jak = !s?.punkt ? 'czeka' : s.punkt.bajt >= PROG ? 'pada' : s.model ? 'moze' : 'sucho';
    return { czas: godzina(ms[i]), opis: `${wzgledem} ${pada}`, kiedy: wzgledem, co: pada, stan: jak, ikona: znakChwili(ms[i], jak, s?.co), opad: { mm: jak === 'pada' ? dekoduj(s.punkt.bajt) : jak === 'moze' ? s.model : 0, co: s?.co } };
  };
  const skok = (nazwa, i, od, koniec) => ({ nazwa, kiedy: godzina(ms[i]), i, od, do: koniec });
  return {
    tryb: 'godzina', ms, teraz: SRODEK, tempo: 170, sloty, opis,
    skoki: [skok('1 h temu', 0, 0, 1), skok('Teraz', SRODEK, SRODEK, SRODEK + 1), skok('Za 1 h', KLATEK - 1, KLATEK - 1, KLATEK)],
  };
}

const krotkiDzien = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'short' });
const dlugiDzien = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'long' });
function osModelu() {
  const od = pelnaGodzina(), koniec = model.zakres()?.do ?? od + 48 * GODZ;
  const ms = Array.from({ length: Math.max(2, Math.round((koniec - od) / GODZ)) }, (_, i) => od + i * GODZ);
  const jutro = dataDnia(od + 24 * GODZ);
  const dni = [];
  ms.forEach((t, i) => {
    const d = dataDnia(t);
    if (dni.at(-1)?.d !== d) dni.push({ d, nazwa: d === dataDnia(od) ? 'Dziś' : d === jutro ? 'Jutro' : dlugiDzien.format(t), od: i, do: i, i });
    const ostatni = dni.at(-1);
    ostatni.do = i + 1;
    if (i !== ostatni.od && godzina(t).startsWith('12') && ostatni.od !== 0) ostatni.i = i; // klik w dzień prowadzi do południa
  });
  let razem = 0; // suma do początku danej godziny
  const sloty = ms.map((t, i) => {
    const g = godzinaAladina(t), dotad = razem;
    razem += g?.opad ?? 0;
    const slupek = stan.warstwa === 'suma' ? dotad >= 0.1 && slupekSumy(dotad) : g && WARSTWY[stan.warstwa].slupek(g);
    const klasy = `${slupek ? 'mokry' : g ? 'suchy' : 'pusty'}${stan.gotowe.has(`${stan.warstwa === 'suma' ? 'opad' : stan.warstwa}/${t}`) ? ' jest' : ''}${i && dni.some((d) => d.od === i) ? ' polnoc' : ''}`;
    return { ...slupek, klasy };
  });
  const opis = (i) => {
    const d = dni.find((x) => i >= x.od && i < x.do);
    const kiedy = d.nazwa.toLocaleLowerCase('pl'), co = tekstZMapy(ms[i]), pole = stan.warstwa === 'opad' && wSiatce(stan.cel.lon, stan.cel.lat) && model.podReka('opad', ms[i]);
    const jak = pole ? (pole.mapa[piksel(stan.cel)] >= PROG ? 'pada' : 'sucho') : null;
    return { czas: godzina(ms[i]), opis: `${kiedy}, ${co}`, kiedy, co, stan: jak, ikona: znakChwili(ms[i], jak ?? 'sucho', pole && rodzajZPola(pole)(piksel(stan.cel))), opad: pole ? { mm: jak === 'pada' ? dekoduj(pole.mapa[piksel(stan.cel)]) : 0, co: rodzajZPola(pole)(piksel(stan.cel)) } : null };
  };
  return { tryb: 'dni', ms, teraz: 0, tempo: 230, sloty, opis, skoki: dni.map((d) => ({ nazwa: d.nazwa[0].toUpperCase() + d.nazwa.slice(1), krotka: ['Dziś', 'Jutro'].includes(d.nazwa) ? null : krotkiDzien.format(ms[d.od]).replace('.', '').replace(/^./, (c) => c.toUpperCase()), i: d.i, od: d.od, do: d.do })) };
}

function ustawTryb(tryb, ms) {
  stan.tryb = tryb;
  if (tryb === 'godzina' && stan.warstwa === 'suma') { stan.warstwa = 'opad'; zaznaczWarstwe(); } // sumę liczy tylko model
  rysuj();
  if (ms != null) os.wybierz(Math.round((ms - pelnaGodzina()) / GODZ));
  pobierzNaZapas();
}
function ustawWarstwe(w) {
  stan.warstwa = w;
  zaznaczWarstwe();
  if (w === 'suma' && stan.tryb === 'godzina') stan.tryb = 'dni';
  rysuj();
  if (w === 'suma' && os.numer() === 0) os.wybierz(Infinity); // od razu widać, ile spadnie przez całe trzy dni
  else pokazMape();
  pobierzNaZapas();
}
/** W tle ściągamy klatki, żeby odtwarzanie szło płynnie: najpierw warstwę, potem liczby pod nazwami. */
function pobierzNaZapas() {
  if (!model.zakres()) return;
  const od = pelnaGodzina(), warstwa = stan.warstwa === 'suma' ? 'opad' : stan.warstwa;
  const godziny = stan.tryb === 'dni' ? osModelu().ms : [od - GODZ, od, od + GODZ];
  const podpisy = ['wiatr', 'suma'].includes(stan.warstwa) ? [] : godziny.map((ms) => ['temp', ms]);
  model.zapas([...godziny.map((ms) => [warstwa, ms]), ...podpisy].filter(([w, ms]) => model.ma(w, ms)));
}

// --- Cel na mapie ---
/** Na telefonie mapa jest nad panelem, więc po wyborze z listy trzeba do niej wrócić. */
const pokazSkutek = () => scrollTo(0, 0);
let anuluj = new AbortController();
async function ustawCel(c, najedz = false) {
  const znane = c.nazwa ? c : [...MIEJSCA, ...stan.moje].find((m) => odlegloscKm(m, c) < 0.4);
  // Prognoza innego miejsca nie może udawać prognozy tego, nawet przez chwilę.
  if (odlegloscKm(stan.cel, c) > 0.4) { stan.zrodla = []; stan.zapis = null; $('otworz-porownanie').disabled = true; }
  stan.cel = znane ? { ...znane, lat: c.lat, lon: c.lon } : { ...c };
  stan.okolica = undefined;
  mapa.ustawCel(stan.cel, najedz);
  opiszCel();
  rysuj();
  rysujOstrzezenia();
  rysujLawiny();
  history.replaceState(history.state, '', `#${stan.cel.lat.toFixed(4)}/${stan.cel.lon.toFixed(4)}`);
  anuluj.abort();
  anuluj = new AbortController();
  const { signal } = anuluj;
  opiszOkolice(stan.cel, signal);
  await wczytajPrognozy(signal);
}

/** Nominatim prosi o najwyżej jedno pytanie na sekundę, więc nazwa miejsca i powiat idą po kolei. */
async function opiszOkolice(cel, signal) {
  if (!cel.nazwa) {
    try { await nazwij(cel, signal); } catch { /* zostaje „Wybrane miejsce” */ }
    await new Promise((r) => setTimeout(r, 1100));
  }
  if (signal.aborted) return;
  let o = null;
  try { o = await okolica(cel, signal); } catch (e) { if (!signal.aborted) console.error(e); }
  if (stan.cel === cel && !signal.aborted) { stan.okolica = o; rysujOstrzezenia(); }
}

function opiszCel() {
  const { nazwa, lat, lon, wysokosc } = stan.cel;
  $('miejsce').textContent = nazwa ?? 'Wybrane miejsce';
  const s = slonce(stan.teraz, lat, lon);
  $('polozenie').textContent = [wysokosc != null && `${liczba(wysokosc, 0)} m n.p.m.`, `słońce ${godzina(s.wschod)}–${godzina(s.zachod)}`].filter(Boolean).join(', ');
  $('polozenie').title = `${liczba(lat, 3)}° N, ${liczba(lon, 3)}° E`;
  localStorage.setItem('pluvia-cel', JSON.stringify({ nazwa, lat, lon }));
  document.querySelectorAll('#miejsca button').forEach((b) => b.setAttribute('aria-pressed', b.textContent === nazwa));
  const zapisane = stan.moje.some((m) => odlegloscKm(m, stan.cel) < 0.4);
  const gwiazda = $('zapisz'), opis = zapisane ? 'Usuń z moich miejsc' : 'Zapisz w moich miejscach';
  gwiazda.setAttribute('aria-pressed', zapisane);
  gwiazda.setAttribute('aria-label', opis);
  gwiazda.title = opis;
}

async function nazwij(cel, signal) {
  const q = new URLSearchParams({ format: 'jsonv2', lat: cel.lat.toFixed(4), lon: cel.lon.toFixed(4), zoom: 13, 'accept-language': 'pl' });
  const o = await fetch(`https://nominatim.openstreetmap.org/reverse?${q}`, { signal });
  const { address: a = {}, name } = await o.json();
  const nazwa = a.village ?? a.town ?? a.city ?? a.hamlet ?? a.suburb ?? a.municipality ?? name;
  if (nazwa && stan.cel === cel) { cel.nazwa = nazwa; opiszCel(); rysuj(); }
}

async function wczytajPrognozy(signal) {
  const cel = stan.cel;
  document.body.classList.add('wczytuje');
  try {
    const { zrodla, wysokosc, zapis } = await prognozy(cel, signal);
    stan.zrodla = zrodla;
    stan.zapis = zapis;
    stan.pobrano = zapis ?? Date.now();
    pokazBrakSieci($('bez-sieci'), zapis, Date.now());
    cel.wysokosc = wysokosc;
    $('blad-prognozy').hidden = true;
    opiszCel();
    rysujPrognoze();
    rysuj();
  } catch (e) {
    if (signal.aborted) return;
    console.error(e);
    $('blad-prognozy').hidden = false;
    if (!stan.zrodla.length) wyczyscPrognoze();
  }
  document.body.classList.remove('wczytuje');
}

/** Bez prognozy dla tego miejsca panel ma być pusty, a nie pokazywać poprzednie. */
function wyczyscPrognoze() {
  for (const id of ['dni', 'godziny', 'zrodla', 'pory']) $(id).replaceChildren();
  $('ktore-zrodlo').textContent = '';
  $('otworz-porownanie').disabled = true;
  pokazBrakSieci($('bez-sieci'), null);
  rysuj();
}

function rysujPrognoze() {
  if (!stan.zrodla.length) return;
  const z = wybraneZrodlo();
  pokazZrodla($('zrodla'), stan.zrodla, z.id, stan.teraz, (id) => {
    stan.wybrane = id;
    localStorage.setItem('pluvia-zrodlo', id);
    rysujSzczegoly();
    rysuj();
  });
  rysujSzczegoly();
  rysujPory();
  $('otworz-porownanie').disabled = false;
  porownanie.odswiez(...doPorownania());
}
function rysujSzczegoly() {
  const z = wybraneZrodlo();
  pokazGodziny($('godziny'), z, stan.teraz);
  $('ktore-zrodlo').textContent = `: ${z.nazwa}`;
  pokazDni($('dni'), podsumuj(stan.zrodla, z.id, stan.teraz), stan.teraz, (d) => {
    const ms = dataDnia(d.ms) === dataDnia(stan.teraz) ? pelnaGodzina() : d.ms + 12 * GODZ;
    // Dni, których mapa już nie obejmuje, pokazuje porównanie modeli.
    if (model.ma(stan.warstwa, ms)) { ustawTryb('dni', ms); pokazSkutek(); } else porownanie.otworz(...doPorownania(), d.ms);
  });
}

const alarmy = () => wybierzOstrzezenia(stan.ostrzezenia?.lista ?? [], stan.okolica, stan.teraz);
const rysujOstrzezenia = () => { pokazOstrzezenia($('ostrzezenia'), alarmy(), stan.teraz, stan.ostrzezenia, pewnosc(stan.ostrzezenia, stan.okolica)); rysujPory(); rysujAlarm(); };
function rysujAlarm() {
  const lista = alarmy(), stopien = Math.max(0, ...lista.map((o) => o.stopien)), znak = $('mini-alarm');
  znak.hidden = !stopien;
  znak.className = `stopien-${stopien}`;
  if (stopien) { znak.replaceChildren(ikona('ostrzezenie')); znak.setAttribute('aria-label', 'Są ostrzeżenia'); znak.setAttribute('role', 'img'); }
}
function rysujPory() {
  pokazPory($('pory'), pory(stan.zrodla, stan.cel, alarmy(), stan.teraz), stan.teraz, { lawinowy: stopienSlowacki(stan.lawiny, stan.cel, stan.teraz), ostrzezenia: pewnosc(stan.ostrzezenia, stan.okolica) }, (ms) => {
    if (model.ma(stan.warstwa, ms)) { ustawTryb('dni', ms); pokazSkutek(); } else porownanie.otworz(...doPorownania(), ms);
  });
}
const rysujLawiny = () => { pokazLawiny($('lawiny'), $('topr'), stan.lawiny, stan.cel, stan.teraz); rysujPory(); };
async function wczytajDodatki() {
  // Stacje, ostrzeżenia i lawiny są dodatkiem: bez nich reszta działa.
  const wez = async (adres) => { const o = await fetch(adres, { signal: AbortSignal.timeout(25_000) }); if (!o.ok) throw new Error(`${adres} ${o.status}`); return { dane: await o.json(), ms: zapisano(o) ?? Date.now() }; };
  const [stacje, ostrzezenia, lawiny] = await Promise.allSettled([wez('/api/stacje'), wez('/api/ostrzezenia'), wez('/api/lawiny')]);
  if (lawiny.status === 'fulfilled') stan.lawiny = lawiny.value.dane;
  else stan.lawiny ??= {}; // zimą w Tatrach zostaje wtedy odesłanie do komunikatów
  rysujLawiny();
  if (stacje.status === 'fulfilled') { stan.stacje = stacje.value.dane; rysuj(); pokazMape(); }
  if (ostrzezenia.status === 'fulfilled') stan.ostrzezenia = { ...ostrzezenia.value.dane, ms: ostrzezenia.value.ms };
  else stan.ostrzezenia ??= null; // starsze zostają, a brak jakichkolwiek trzeba powiedzieć wprost
  rysujOstrzezenia();
}

/** Bez pól modelu zostaje sam radar: bez płatków, liczb pod nazwami i mapy na trzy dni. */
async function wczytajModel() {
  try {
    await model.odswiez();
    pokazMape();
    pobierzNaZapas();
    if (stan.tryb === 'dni') rysuj();
  } catch (e) { console.error(e); stan.mapaModelu = false; }
  try {
    if (!stan.wysokosci) {
      const o = await fetch('/wysokosci.bin');
      stan.wysokosci = odkodujWysokosci(new Uint8Array(await new Response(o.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()));
    }
    await przygotujGory(stan.wysokosci);
    rysuj();
    pokazMape();
  } catch (e) { console.error(e); }
}

// --- Guziki ---
function rysujMiejsca() {
  const grupa = (podpis, lista) => lista.length > 0 && el('div.kraj', { role: 'group', 'aria-label': podpis }, el('span.kraj-nazwa', {}, podpis),
    lista.map((m) => el('button', { type: 'button', onclick: () => { ustawCel(m, true); pokazSkutek(); } }, m.nazwa)));
  $('miejsca').replaceChildren(...[
    grupa('Moje', stan.moje), grupa('Polska', MIEJSCA.filter((m) => !m.kraj)), grupa('Słowacja', MIEJSCA.filter((m) => m.kraj === 'sk')),
  ].filter(Boolean));
}
function zaznaczWarstwe() {
  for (const b of $('warstwy').children) { const tak = b.dataset.warstwa === stan.warstwa; b.setAttribute('aria-checked', tak); b.tabIndex = tak ? 0 : -1; }
  const w = WARSTWY[stan.warstwa];
  $('guzik-warstwy').replaceChildren(ikona(w.ikona), el('span', {}, w.nazwa));
  $('guzik-warstwy').setAttribute('aria-label', `Co pokazać na mapie, teraz: ${w.nazwa}`);
}
$('warstwy').append(...Object.entries(WARSTWY).map(([id, w]) => el('button', { type: 'button', role: 'radio', 'data-warstwa': id, onclick: () => { ustawWarstwe(id); menu(false); } },
  ikona(w.ikona), el('span', {}, w.nazwa))));
$('warstwy').addEventListener('keydown', (e) => {
  const krok = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (!krok) return;
  e.preventDefault();
  const id = Object.keys(WARSTWY), nowa = id[(id.indexOf(stan.warstwa) + krok + id.length) % id.length];
  ustawWarstwe(nowa);
  $('warstwy').querySelector(`[data-warstwa="${nowa}"]`).focus();
});
// Na telefonie warstwy, legenda i widoki krajów czekają pod jednym guzikiem, żeby nie zasłaniały mapy.
let zamkniete = 0;
const zamknietoMenu = () => performance.now() - zamkniete < 600; // to stuknięcie miało tylko schować menu
function menu(otworz) {
  $('guzik-warstwy').setAttribute('aria-expanded', otworz);
  document.querySelector('.okno-mapy').classList.toggle('menu', otworz);
}
$('guzik-warstwy').onclick = () => menu($('guzik-warstwy').getAttribute('aria-expanded') !== 'true');
document.addEventListener('pointerdown', (e) => {
  if ($('guzik-warstwy').getAttribute('aria-expanded') !== 'true' || e.target.closest?.('#guzik-warstwy, .menu-mapy')) return;
  menu(false);
  if (e.target.closest?.('#mapa')) zamkniete = performance.now();
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') menu(false); });
$('udostepnij').append(ikona('udostepnij'));
$('topr').prepend(ikona('ostrzezenie'));
// Gdy strona wpuszcza tylko z tajnym linkiem, wysyłany adres musi go mieć. Pobieramy go wcześniej, bo okno wysyłania nie może czekać.
let tajnyLink = null;
fetch('/api/link').then((o) => o.json()).then((d) => { tajnyLink = d.link; }).catch(() => { /* bez zasięgu wyślemy zwykły adres */ });
$('udostepnij').onclick = async () => {
  const adres = tajnyLink ? location.origin + tajnyLink + location.hash : location.href;
  const guzik = $('udostepnij'), tytul = `Pluvia: ${stan.cel.nazwa ?? 'pogoda'}`;
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return void await navigator.share({ title: tytul, url: adres });
    await navigator.clipboard.writeText(adres);
  } catch { return; } // anulowane przez użytkownika albo bez dostępu do schowka
  const opis = guzik.title;
  guzik.replaceChildren(ikona('gotowe')); guzik.title = 'Link skopiowany'; guzik.setAttribute('aria-label', 'Link skopiowany');
  setTimeout(() => { guzik.replaceChildren(ikona('udostepnij')); guzik.title = opis; guzik.setAttribute('aria-label', opis); }, 2000);
};
$('zapisz').append(ikona('gwiazda'));
$('zapisz').onclick = () => {
  const { lat, lon, nazwa } = stan.cel;
  const bez = stan.moje.filter((m) => odlegloscKm(m, stan.cel) >= 0.4);
  stan.moje = bez.length < stan.moje.length ? bez : [...stan.moje, { nazwa: nazwa ?? `${liczba(lat, 2)}, ${liczba(lon, 2)}`, lat, lon }];
  localStorage.setItem('pluvia-moje', JSON.stringify(stan.moje));
  rysujMiejsca();
  opiszCel();
};
function podpiszMotyw() {
  const opis = motyw() === 'noc' ? 'Włącz jasny motyw' : 'Włącz tryb nocny';
  $('motyw').setAttribute('aria-label', opis);
  $('motyw').title = opis;
}
$('motyw').append(ikona('slonceKsiezyc'));
function zmienMotyw() {
  ustawMotyw(motyw() === 'noc' ? 'dzien' : 'noc');
  podpiszMotyw();
  mapa.motyw(motyw());
  niebo.przemaluj();
  porownanie.przemaluj();
  rysujPrognoze();
  rysuj();
  pokazMape();
}
// Noc przechodzi w dzień płynnie, o ile przeglądarka to potrafi i nikt nie prosił o mniej ruchu.
$('motyw').onclick = () => (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches ? document.startViewTransition(zmienMotyw) : zmienMotyw());
stworzSzukanie($('szukaj'), $('wyniki'), { znane: () => [...stan.moje, ...MIEJSCA], naWybor: (m) => { ustawCel(m, true); pokazSkutek(); } });
for (const w of ['tatry', 'polska', 'slowacja']) $(`widok-${w}`).onclick = () => { mapa.widok(w); menu(false); };
$('otworz-porownanie').onclick = () => porownanie.otworz(...doPorownania());
$('ponow').onclick = () => wczytajPrognozy(anuluj.signal);

// Spacja odtwarza mapę, o ile nie jest akurat potrzebna gdzie indziej.
document.addEventListener('keydown', (e) => {
  if (e.key !== ' ' || $('porownanie').open || e.target.closest?.('button, input, summary, a, dialog')) return;
  e.preventDefault();
  os.graj();
});

// --- Start i odświeżanie ---
function odswiez(wszystko = false) {
  const nowy = terazSlot(), nowaChwila = nowy !== stan.teraz;
  if (nowaChwila) {
    const patrzyNa = os.numer();
    stan.teraz = nowy;
    for (const ms of stan.klatki.keys()) if (ms < nowy - 65 * MIN) stan.klatki.delete(ms);
    if (stan.tryb === 'godzina') { rysuj(); os.wybierz(patrzyNa); } else rysuj();
    rysujPrognoze();
  }
  pracownik.postMessage({ teraz: stan.teraz });
  pokazBrakSieci($('bez-sieci'), stan.zapis, Date.now());
  // Póki dane są z pamięci albo ich nie ma, co minutę sprawdzamy, czy wrócił zasięg.
  const ponow = wszystko || (navigator.onLine && (stan.zapis || !$('blad-prognozy').hidden));
  if (nowaChwila || ponow) wczytajDodatki();
  // Liczy się wiek prognozy, a nie godzina na zegarze, bo uśpiona zakładka może wrócić o dowolnej porze.
  if (ponow || (nowaChwila && Date.now() - stan.pobrano > 28 * MIN)) { wczytajPrognozy(anuluj.signal); wczytajModel(); }
  if (stan.okolica === null) opiszOkolice(stan.cel, anuluj.signal);
}

ulozTelefon({
  mini: $('mini'), czas: $('czas'), szukaj: document.querySelector('.szukaj'), oknoMapy: document.querySelector('.okno-mapy'), scena: document.querySelector('.scena'),
  naPasek: (wys) => mapa.odstep(wys), naZasloniecie: (tak) => mapa.wstrzymaj(tak),
});
document.querySelector('.szukaj').prepend(ikona('lupa'));
podpiszMotyw();
rysujMiejsca();
zaznaczWarstwe();
rysuj();
ustawCel(stan.cel);
wczytajDodatki();
wczytajModel();
odswiez();
setInterval(() => { if (!document.hidden) odswiez(); }, MIN);
document.addEventListener('visibilitychange', () => { if (!document.hidden) odswiez(); });
// Po powrocie zasięgu od razu bierzemy świeże dane.
addEventListener('online', () => odswiez(true));
wlaczPraceBezSieci();
