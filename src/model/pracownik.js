// Osobny wątek: pobiera pola modelu i przekłada je na mapę, żeby strona się nie zacinała.
import * as pola from './pola.js';

const spakowane = async (adres) => {
  const o = await fetch(adres);
  if (!o.ok) throw new Error(`${adres} ${o.status}`);
  return new Uint8Array(await new Response(o.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
};
const znacznik = (ms) => new Date(ms).toISOString().slice(0, 13).replace(/\D/g, '');

/** Pobiera raz; po błędzie pozwala spróbować ponownie. */
const raz = (zrob) => { let p = null; return () => (p ??= zrob().catch((e) => { p = null; throw e; })); };
const teren = raz(async () => pola.odkodujWysokosci(await spakowane('/wysokosci.bin')));
const wysModelu = raz(() => spakowane('/api/model/wysokosci'));

const surowe = new Map(); // "przebieg/warstwa/godzina" -> obietnica; surowe pola są kilka razy mniejsze niż gotowe
const klucz = ({ przebieg, warstwa, ms }) => `${przebieg}/${warstwa}/${znacznik(ms)}`;
function pobierz(z) {
  const k = klucz(z);
  if (!surowe.has(k)) {
    surowe.set(k, spakowane(`/api/model/${k}`).then((s) => { postMessage({ typ: 'jest', warstwa: z.warstwa, ms: z.ms }); return s; })
      .catch((e) => { surowe.delete(k); throw e; }));
  }
  return surowe.get(k);
}

const GODZ = 3_600_000;
/** Suma opadu od `od` do `ms`: potrzebne są wszystkie godziny po drodze, pobierane najwyżej po sześć naraz. */
async function godzinyOpadu({ przebieg, od, ms }) {
  const czasy = Array.from({ length: Math.max(0, Math.round((ms - od) / GODZ)) }, (_, i) => od + (i + 1) * GODZ), wynik = [];
  for (let i = 0; i < czasy.length; i += 6) {
    wynik.push(...await Promise.all(czasy.slice(i, i + 6).map((t) => pobierz({ przebieg, warstwa: 'opad', ms: t }))));
  }
  return wynik;
}

async function gotowe(z) {
  if (z.warstwa === 'suma') return pola.suma(await godzinyOpadu(z));
  const s = await pobierz(z);
  return z.warstwa === 'temp' ? pola.temp(s, await wysModelu(), await teren()) : pola[z.warstwa](s);
}

let kolejka = [], wToku = 0;
function zKolejki() {
  while (wToku < 4 && kolejka.length) {
    const z = kolejka.shift();
    if (surowe.has(klucz(z))) continue;
    wToku++;
    pobierz(z).catch(() => {}).finally(() => { wToku--; zKolejki(); });
  }
}

onmessage = async ({ data: z }) => {
  if (z.typ === 'zapas') {
    for (const k of surowe.keys()) if (!k.startsWith(z.przebieg)) surowe.delete(k);
    kolejka = z.lista;
    return zKolejki();
  }
  try {
    const dane = await gotowe(z);
    postMessage({ typ: 'pole', nr: z.nr, dane }, Object.values(dane).map((t) => t.buffer));
  } catch (e) {
    postMessage({ typ: 'pole', nr: z.nr, blad: e.message });
  }
};
