// Wątek w tle: pobiera mapy radarowe, liczy prognozę ruchu i oddaje gotowe klatki.
import { wczytajMape, naZnacznik } from './odczyt.js';
import { poleRuchu, przesuwaj } from './nowcast.js';
import { NAJDALEJ } from './siatka.js';

const MIN = 60_000;
const KROK = 5 * MIN;
const pomiary = new Map(); // ms -> Uint8Array
let policzonoDla = 0;

async function pobierz(ms) {
  if (pomiary.has(ms)) return pomiary.get(ms);
  // Bez słowackiej mapy da się żyć, bez polskiej nie: wtedy tej chwili po prostu nie pokazujemy.
  const [pl, sk] = await Promise.all(['pl', 'sk'].map(async (kraj) => {
    const o = await fetch(`/api/radar/${kraj}/${naZnacznik(ms)}`).catch(() => null);
    return o?.ok ? o.arrayBuffer() : null;
  }));
  if (!pl) return null;
  const mapa = await wczytajMape(pl, sk);
  pomiary.set(ms, mapa);
  postMessage({ typ: 'klatka', ms, mapa, prognoza: false });
  return mapa;
}

/** Gdy brakuje mapy sprzed dokładnie 15 min, nie zgadujemy ruchu z innej odległości. */
async function trojka(T) {
  for (const cofnij of [0, KROK, 2 * KROK]) {
    const m = await Promise.all([30, 15, 0].map((d) => pobierz(T - cofnij - d * MIN)));
    if (m.every(Boolean)) return m;
    const dwie = m.slice(1);
    if (dwie.every(Boolean)) return dwie;
  }
  return null;
}

onmessage = async ({ data: { teraz } }) => {
  try {
    const o = await fetch('/api/radar/najnowszy');
    if (!o.ok) throw new Error('radar');
    const { ms: T, slowacja } = await o.json();
    const najnowsza = await pobierz(T);
    if (!najnowsza) throw new Error('radar');

    const koniec = teraz + 60 * MIN;
    if (policzonoDla !== T + koniec) {
      const mapy = await trojka(T);
      if (mapy) {
        const klatki = przesuwaj(najnowsza, poleRuchu(mapy), 5, Math.min(NAJDALEJ / 5, Math.max(1, (koniec - T) / KROK)));
        klatki.forEach((mapa, i) =>
          postMessage({ typ: 'klatka', ms: T + (i + 1) * KROK, mapa, prognoza: true, naprzod: (i + 1) * 5 }, [mapa.buffer]));
        policzonoDla = T + koniec;
      }
    }
    postMessage({ typ: 'aktualne', T, slowacja });

    for (let ms = T - KROK; ms >= teraz - 60 * MIN; ms -= 3 * KROK)
      await Promise.all([0, 1, 2].map((i) => ms - i * KROK).filter((m) => m >= teraz - 60 * MIN).map(pobierz));
    for (const ms of pomiary.keys()) if (ms < teraz - 70 * MIN) pomiary.delete(ms);
    postMessage({ typ: 'komplet', T, slowacja });
  } catch (e) {
    console.error(e);
    postMessage({ typ: 'blad' });
  }
};
