// Prognoza dla gór, wspólna dla wszystkich urządzeń. Jedno pobranie to 300 punktów, a darmowy limit Open-Meteo
// to ok. 10 000 punktów dziennie na jeden adres w sieci, czyli na cały dom. Dlatego pytamy raz na 3 godziny i rozdajemy kopię.
import { ZRODLA } from '../src/zrodla.js';
import { glosy, WEZLY } from '../src/gory.js';

const MIN = 60_000, GODZ = 60 * MIN;
const WAZNE = 3 * GODZ; // modele liczą się co 3–6 godzin
const NAPRZOD = 12; // godzin prognozy; gdy limit się skończy, stara kopia wystarcza na tyle
const PRZERWA = 15 * MIN; // po nieudanej próbie nie pukamy od razu znowu

const KOPIA = 'https://pamiec.pluvia/gory', STOP = 'https://pamiec.pluvia/gory/przerwa';
const zapis = (dane, ms) => new Response(JSON.stringify(dane), { headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${ms / 1000}` } });

/** Odpowiedź Open-Meteo na to, czego potrzebuje mapa: dla każdej godziny i punktu zgoda modeli i ilość wody. */
export function policz(punkty, teraz) {
  if (punkty.length !== WEZLY.length) throw new Error(`góry: ${punkty.length} punktów zamiast ${WEZLY.length}`);
  const czasy = punkty[0].hourly.time.slice(0, -1).map((t) => t * 1000);
  const setne = (v) => Math.round(v * 100) / 100;
  // Open-Meteo podaje sumę za minioną godzinę, więc bierzemy następny wpis (jak w src/zrodla.js).
  const wezly = czasy.map((_, g) => punkty.map((p) => glosy(ZRODLA.map((z) => p.hourly[`precipitation_${z.id}`]?.[g + 1]))));
  return { pobrane: teraz, czasy, udzial: wezly.map((w) => w.map((x) => setne(x.udzial))), mm: wezly.map((w) => w.map((x) => setne(x.mm))) };
}

async function pobierz() {
  const q = new URLSearchParams({
    latitude: WEZLY.map(([, lat]) => lat.toFixed(2)).join(), longitude: WEZLY.map(([lon]) => lon.toFixed(2)).join(),
    hourly: 'precipitation', models: ZRODLA.map((z) => z.id).join(), timeformat: 'unixtime', past_hours: 2, forecast_hours: NAPRZOD + 1,
  });
  const o = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal: AbortSignal.timeout(20_000) });
  if (!o.ok) throw new Error(`góry: Open-Meteo ${o.status}`);
  const dane = policz(await o.json(), Date.now());
  await caches.default.put(KOPIA, zapis(dane, NAPRZOD * GODZ));
  return dane;
}

let trwa = null; // kto przyjdzie w trakcie pobierania, czeka na to samo
/** Dane dla mapy albo null, gdy nie ma nawet starej kopii. */
export async function gory(ctx) {
  const kopia = await (await caches.default.match(KOPIA))?.json();
  if (kopia && Date.now() - kopia.pobrane < WAZNE) return kopia;
  if (!trwa && await caches.default.match(STOP)) return kopia ?? null;
  trwa ??= pobierz().catch(async (e) => {
    console.error(e.message);
    await caches.default.put(STOP, zapis({}, PRZERWA));
    return null;
  }).finally(() => { trwa = null; });
  ctx.waitUntil(trwa); // ktoś może zamknąć stronę, a inni dalej czekają
  return (await trwa) ?? kopia ?? null;
}
