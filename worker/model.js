// Pola modelu ALADIN z otwartego archiwum Open-Meteo na AWS. Plik jednej godziny ma 25 MB na pół Europy,
// a my czytamy z niego tylko potrzebną zmienną i wycinek z Polską i Słowacją, więc do strony leci 5–150 kB.
import { OmFileReader, OmDataType } from '@openmeteo/file-reader';
import { K0, W0, SZER_A, WYS_A, SZER_W, WYS_W } from '../src/model/aladin.js';
import { koduj } from '../src/radar/siatka.js';

const BAZA = 'https://openmeteo.s3.amazonaws.com';
const MODEL = 'chmi_aladin_central_europe_2km';
const OGON = 200_000; // na końcu pliku leży cały spis treści
const OKNO = 384_000; // jedna zmienna dla naszego wycinka mieści się w takim kawałku

const kawalek = async (adres, zakres) => {
  const o = await fetch(adres, { headers: { Range: `bytes=${zakres}` }, signal: AbortSignal.timeout(20_000) });
  if (o.status !== 206) throw Object.assign(new Error(`${o.status} ${adres}`), { brak: o.status === 404 || o.status === 403 });
  return { bajty: new Uint8Array(await o.arrayBuffer()), calosc: +o.headers.get('content-range').split('/')[1] };
};

/** Zamiast kilkunastu drobnych zapytań do serwera za oceanem robimy dwa, trzy większe. */
async function otworz(adres) {
  const ogon = await kawalek(adres, `-${OGON}`);
  const okna = [{ od: ogon.calosc - ogon.bajty.length, bajty: ogon.bajty }];
  return OmFileReader.create({
    async getBytes(od, ile) {
      let o = okna.find((x) => od >= x.od && od + ile <= x.od + x.bajty.length);
      if (!o) {
        const { bajty } = await kawalek(adres, `${od}-${Math.min(ogon.calosc, od + Math.max(ile, OKNO)) - 1}`);
        okna.push(o = { od, bajty });
      }
      return o.bajty.slice(od - o.od, od - o.od + ile);
    },
    count: async () => ogon.calosc,
    close: async () => {},
  });
}

const zakres = { type: OmDataType.FloatArray, ranges: [{ start: W0, end: W0 + WYS_A }, { start: K0, end: K0 + SZER_A }] };
async function zmienna(plik, nazwa) {
  const z = await plik.getChildByName(nazwa);
  if (!z) throw new Error(`model bez zmiennej ${nazwa}`);
  try { return await z.read(zakres); } finally { z.dispose(); }
}

const ILE = SZER_A * WYS_A;
const bajt = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/** Każda warstwa to jedna lub kilka plansz po bajcie na oczko, jedna za drugą. Odczyt: src/model/pola.js. */
const WARSTWY = {
  async opad(plik) {
    const opad = await zmienna(plik, 'precipitation'), snieg = await zmienna(plik, 'snowfall_water_equivalent');
    const w = new Uint8Array(2 * ILE);
    for (let i = 0; i < ILE; i++) {
      if (!(opad[i] >= 0.05)) continue;
      w[i] = koduj(opad[i]);
      const czesc = snieg[i] / opad[i];
      w[ILE + i] = czesc > 0.75 ? 2 : czesc > 0.25 ? 1 : 0;
    }
    return w;
  },
  async temp(plik) {
    return Uint8Array.from(await zmienna(plik, 'temperature_2m'), (t) => bajt((t + 50) * 2.5));
  },
  async wiatr(plik) {
    const sila = await zmienna(plik, 'wind_speed_10m'), skad = await zmienna(plik, 'wind_direction_10m');
    const porywy = await zmienna(plik, 'wind_gusts_10m');
    const w = new Uint8Array(ILE + 2 * SZER_W * WYS_W);
    for (let i = 0; i < ILE; i++) w[i] = bajt(porywy[i] * 3);
    // Kierunek służy tylko do rysowania smug, więc wystarcza co drugie oczko.
    for (let r = 0, j = ILE; r < WYS_W; r++) for (let k = 0; k < SZER_W; k++, j++) {
      const i = 2 * (r * SZER_A + k), kat = (skad[i] * Math.PI) / 180;
      w[j] = bajt(128 - sila[i] * Math.sin(kat) * 2); // na wschód
      w[SZER_W * WYS_W + j] = bajt(128 - sila[i] * Math.cos(kat) * 2); // na północ
    }
    return w;
  },
  async chmury(plik) {
    return Uint8Array.from(await zmienna(plik, 'cloud_cover'), (c) => bajt(c));
  },
};
export const NAZWY = Object.keys(WARSTWY).join('|');

const naMs = (z) => Date.UTC(+z.slice(0, 4), +z.slice(4, 6) - 1, +z.slice(6, 8), +z.slice(8, 10));
const GODZ = 3_600_000;

const spakowane = (bajty) =>
  new Response(new Response(bajty).body.pipeThrough(new CompressionStream('deflate')), {
    headers: { 'content-type': 'application/octet-stream', 'cache-control': 'public, max-age=86400, immutable' },
  });

/** Który przebieg modelu jest najnowszy i jakie godziny obejmuje. */
export async function przebieg() {
  const o = await fetch(`${BAZA}/data_spatial/${MODEL}/latest.json`, { signal: AbortSignal.timeout(15_000) });
  if (!o.ok) throw new Error(`latest.json ${o.status}`);
  const { reference_time, valid_times } = await o.json();
  return { przebieg: reference_time.slice(0, 13).replace(/\D/g, ''), od: Date.parse(valid_times[0]), do: Date.parse(valid_times.at(-1)) };
}

/** null, gdy adres jest zły; inaczej funkcja, która przygotuje odpowiedź. */
export function klatka(przebiegu, warstwa, godziny) {
  const start = naMs(przebiegu), ms = naMs(godziny);
  if (!(start % (3 * GODZ) === 0) || Date.now() - start > 96 * GODZ || start > Date.now()) return null;
  if (!(ms >= start && ms <= start + 72 * GODZ)) return null;
  const d = (t) => new Date(t).toISOString();
  const katalog = `${d(start).slice(0, 10).replaceAll('-', '/')}/${d(start).slice(11, 13)}00Z`;
  const plik = `${d(ms).slice(0, 13)}00.om`;
  return async () => {
    const p = await otworz(`${BAZA}/data_spatial/${MODEL}/${katalog}/${plik}`);
    try { return spakowane(await WARSTWY[warstwa](p)); } finally { p.dispose(); }
  };
}

/** Wysokość terenu, jaką widzi model: potrzebna, żeby temperaturę przeliczyć na prawdziwe góry. */
export async function wysokosci() {
  const p = await otworz(`${BAZA}/data/${MODEL}/static/HSURF.om`);
  try { return spakowane(Uint8Array.from(await p.read(zakres), (h) => bajt((h + 10) / 10))); } finally { p.dispose(); }
}
