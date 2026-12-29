// Pośrednik: polskie i słowackie radary nie pozwalają czytać swoich plików wprost z przeglądarki,
// więc pobieramy je tutaj i zapamiętujemy, żeby nie odpytywać ich przy każdym gościu.
import STACJE_SK from './stacje-sk.json';
import { ostrzezenia, NA_ILE } from './ostrzezenia.js';
import { lawiny, NA_ILE_LAWINY } from './lawiny.js';
import { gory } from './gory.js';
import { przebieg, klatka, wysokosci, NAZWY } from './model.js';

const IMGW = 'https://danepubliczne.imgw.pl';
const SHMU = 'https://opendata.shmu.sk/meteorology';
const RADARY = {
  pl: (z) => `${IMGW}/pl/datastore/getfiledown/Oper/Polrad/Produkty/POLCOMP/COMPO_SRI.comp.sri/${z}0000dBR.sri.h5`,
  sk: (z) => `${SHMU}/weather/radar/composite/skcomp/cappi2km/${z.slice(0, 8)}/T_PANV22_C_LZIB_${z}00.hdf`,
};
const MIN = 60_000;
const KROK = 5 * MIN;

const znacznik = (ms) => new Date(ms).toISOString().slice(0, 16).replace(/[-T:]/g, '');

const json = (dane, sekundy = 0, status = 200) =>
  new Response(JSON.stringify(dane), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': sekundy ? `public, max-age=${sekundy}` : 'no-store',
    },
  });

/** Odpowiedź z pamięci podręcznej albo świeża; zapamiętujemy tylko udane. */
async function zPamieci(klucz, ctx, zrob) {
  const adres = new Request(`https://pamiec.pluvia/${klucz}`);
  const jest = await caches.default.match(adres);
  if (jest) return jest;
  const swieza = await zrob();
  if (swieza.ok && swieza.headers.get('cache-control') !== 'no-store')
    ctx.waitUntil(caches.default.put(adres, swieza.clone()));
  return swieza;
}

function radar(kraj, z, ctx) {
  const ms = Date.UTC(+z.slice(0, 4), +z.slice(4, 6) - 1, +z.slice(6, 8), +z.slice(8, 10), +z.slice(10));
  const wiek = Date.now() - ms;
  if (znacznik(ms) !== z || ms % KROK || wiek < 0 || wiek > 70 * 60 * MIN)
    return json({ blad: 'zły czas' }, 0, 400);
  return zPamieci(`radar/${kraj}/${z}`, ctx, async () => {
    const o = await fetch(RADARY[kraj](z), { signal: AbortSignal.timeout(15_000) });
    const plik = await o.arrayBuffer();
    // Gdy pliku jeszcze nie ma, IMGW odpowiada kodem 200 i krótkim tekstem zamiast HDF5.
    const hdf = plik.byteLength > 1000 && new DataView(plik).getUint32(0) === 0x89484446;
    if (!o.ok || !hdf) return json({ blad: 'brak mapy' }, 0, 404);
    return new Response(plik, {
      headers: { 'content-type': 'application/x-hdf5', 'cache-control': 'public, max-age=14400, immutable' },
    });
  });
}

const najnowszy = (ctx) =>
  zPamieci('najnowszy', ctx, async () => {
    const teraz = Math.floor(Date.now() / KROK) * KROK;
    // Słowacka mapa bywa o kilka minut późniejsza. Wolimy chwilę starszą, ale obejmującą całe Tatry;
    // gdy słowacki radar milczy dłużej, zostajemy przy samym polskim.
    let polska = null;
    for (let i = 0; i <= 12; i++) {
      const ms = teraz - i * KROK, z = znacznik(ms);
      if (!(await radar('pl', z, ctx)).ok) continue;
      polska ??= ms;
      if ((await radar('sk', z, ctx)).ok) return json({ ms, slowacja: true }, 30);
      if (polska - ms >= 3 * KROK) break;
    }
    return polska ? json({ ms: polska, slowacja: false }, 30) : json({ blad: 'radary milczą od godziny' }, 0, 503);
  });

const stacje = (ctx) =>
  zPamieci('stacje2', ctx, async () => {
    const [pl, sk] = await Promise.allSettled([stacjePolskie(), stacjeSlowackie()]);
    for (const w of [pl, sk]) if (w.status === 'rejected') console.error('stacje', w.reason);
    const lista = [...(pl.value ?? []), ...(sk.value ?? [])];
    return lista.length ? json(lista, 180) : json({ blad: 'brak danych ze stacji' }, 0, 502);
  });

async function pobierz(adres) {
  const o = await fetch(adres, { signal: AbortSignal.timeout(20_000) });
  if (!o.ok) throw new Error(`${o.status} ${adres}`);
  return o;
}

async function stacjePolskie() {
  const o = await pobierz(`${IMGW}/api/data/meteo/`);
  const czas = (s) => (s ? Date.parse(s.replace(' ', 'T') + 'Z') : 0);
  const swieze = (s) => Date.now() - czas(s) < 90 * MIN;
  const lista = [];
  for (const s of await o.json()) {
    const opad = s.opad_10min !== null && swieze(s.opad_10min_data);
    const temp = s.temperatura_powietrza != null && swieze(s.temperatura_powietrza_data);
    // Najsilniejszy wiatr z ostatniego pomiaru, w km/h jak wszędzie na stronie.
    const wiatr = s.wiatr_predkosc_maksymalna != null && swieze(s.wiatr_predkosc_maksymalna_data);
    if (!opad && !temp && !wiatr) continue;
    lista.push({
      nazwa: s.nazwa_stacji, lat: +s.lat, lon: +s.lon,
      opad: opad ? +s.opad_10min : null, pada: opad && +s.opad_10min > 0, minuty: 10, opadMs: opad ? czas(s.opad_10min_data) : null,
      temp: temp ? +s.temperatura_powietrza : null, tempMs: temp ? czas(s.temperatura_powietrza_data) : null,
      porywy: wiatr ? Math.round(s.wiatr_predkosc_maksymalna * 3.6) : null, porywyMs: wiatr ? czas(s.wiatr_predkosc_maksymalna_data) : null,
    });
  }
  return lista;
}

/** Słowackie stacje podają też, przez ile sekund każdej minuty padało, więc łapią nawet opad śladowy. */
async function stacjeSlowackie() {
  const ostatni = async (adres, wzor) => {
    const nazwy = [...(await (await pobierz(adres)).text()).matchAll(wzor)].map((m) => m[1]);
    if (!nazwy.length) throw new Error(`pusto: ${adres}`);
    return nazwy.sort().at(-1);
  };
  const baza = `${SHMU}/climate/now/data/`;
  const dzien = await ostatni(baza, /href="(\d{8})\/"/g);
  const plik = await ostatni(`${baza}${dzien}/`, /href="(aws1min[^"]+\.json)"/g);
  const { data } = await (await pobierz(`${baza}${dzien}/${plik}`)).json();
  const stacje = new Map();
  for (const w of data) {
    const opis = STACJE_SK[w.ind_kli];
    const ms = Date.parse(`${w.minuta}Z`);
    if (!opis || Date.now() - ms > 90 * MIN) continue;
    const s = stacje.get(w.ind_kli) ?? {
      nazwa: opis[0], lat: opis[1], lon: opis[2], opad: null, sekundy: 0, minuty: 0, opadMs: null, temp: null, tempMs: null, porywy: null, porywyMs: null,
    };
    if (w.zra_trv != null) {
      s.opad = (s.opad ?? 0) + (w.zra_uhrn ?? 0);
      s.sekundy += w.zra_trv;
      s.minuty++;
      s.opadMs = Math.max(s.opadMs ?? 0, ms);
    }
    if (w.t != null && ms >= (s.tempMs ?? 0)) { s.temp = w.t; s.tempMs = ms; }
    if (w.vie_max_rych != null) { s.porywy = Math.max(s.porywy ?? 0, Math.round(w.vie_max_rych * 3.6)); s.porywyMs = Math.max(s.porywyMs ?? 0, ms); }
    stacje.set(w.ind_kli, s);
  }
  return [...stacje.values()].map(({ sekundy, ...s }) => ({ ...s, pada: s.opad > 0 || (s.minuty > 0 && sekundy >= 20 * s.minuty) }));
}

function meteoblue(url, env, ctx) {
  // Bez klucza strona po prostu nie pokazuje tego źródła.
  if (!env.METEOBLUE_KEY) return json({ dostepne: false }, 300);
  const lat = Number(url.searchParams.get('lat')), lon = Number(url.searchParams.get('lon'));
  if (!(lat > 47 && lat < 56 && lon > 12 && lon < 26)) return json({ blad: 'poza mapą' }, 0, 400);
  const miejsce = `lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`;
  return zPamieci(`meteoblue/${miejsce}`, ctx, async () => {
    const o = await fetch(
      `https://my.meteoblue.com/packages/basic-1h?${miejsce}&format=json&timeformat=timestamp_utc&windSpeedUnit=km/h&forecast_days=5&apikey=${env.METEOBLUE_KEY}`,
      { signal: AbortSignal.timeout(15_000) },
    );
    if (!o.ok) return json({ blad: `meteoblue odpowiada ${o.status}` }, 0, 502);
    const { data_1h: d } = await o.json();
    return json({ dostepne: true, ...d }, 3600);
  });
}

const MODEL = new RegExp(`^/api/model/(\\d{10})/(${NAZWY})/(\\d{10})$`);
async function pole([, start, warstwa, godzina], ctx) {
  const zrob = klatka(start, warstwa, godzina);
  if (!zrob) return json({ blad: 'zły czas' }, 0, 400);
  return zPamieci(`model2/${start}/${warstwa}/${godzina}`, ctx, () => zrob().catch((e) => {
    if (e.brak) return json({ blad: 'brak tej godziny' }, 0, 404);
    throw e;
  }));
}

export default {
  async fetch(zadanie, env, ctx) {
    const url = new URL(zadanie.url);
    if (zadanie.method !== 'GET') return json({ blad: 'tylko GET' }, 0, 405);
    try {
      if (url.pathname === '/api/radar/najnowszy') return await najnowszy(ctx);
      const r = url.pathname.match(/^\/api\/radar\/(pl|sk)\/(\d{12})$/);
      if (r) return await radar(r[1], r[2], ctx);
      if (url.pathname === '/api/model') return await zPamieci('model', ctx, async () => json(await przebieg(), 600));
      if (url.pathname === '/api/model/wysokosci') return await zPamieci('model/wysokosci', ctx, wysokosci);
      const m = url.pathname.match(MODEL);
      if (m) return await pole(m, ctx);
      if (url.pathname === '/api/gory') {
        const dane = await gory(ctx);
        return dane ? json(dane, 300) : json({ blad: 'brak prognozy dla gór' }, 0, 503);
      }
      if (url.pathname === '/api/ostrzezenia') return await zPamieci('ostrzezenia', ctx, async () => json(await ostrzezenia(), NA_ILE));
      if (url.pathname === '/api/lawiny') return await zPamieci('lawiny', ctx, async () => json(await lawiny(), NA_ILE_LAWINY));
      if (url.pathname === '/api/stacje') return await stacje(ctx);
      if (url.pathname === '/api/meteoblue') return await meteoblue(url, env, ctx);
    } catch (e) {
      console.error(url.pathname, e);
      return json({ blad: 'źródło danych nie odpowiada' }, 0, 502);
    }
    return json({ blad: 'nie ma takiego adresu' }, 0, 404);
  },
};
