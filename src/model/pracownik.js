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
function pobierz(klucz) {
  if (!surowe.has(klucz)) surowe.set(klucz, spakowane(`/api/model/${klucz}`).catch((e) => { surowe.delete(klucz); throw e; }));
  return surowe.get(klucz);
}
const klucz = ({ przebieg, warstwa, ms }) => `${przebieg}/${warstwa}/${znacznik(ms)}`;

async function gotowe(z) {
  const s = await pobierz(klucz(z));
  return z.warstwa === 'temp' ? pola.temp(s, await wysModelu(), await teren()) : pola[z.warstwa](s);
}

let kolejka = [], wToku = 0;
function zKolejki() {
  while (wToku < 4 && kolejka.length) {
    const z = kolejka.shift();
    if (surowe.has(klucz(z))) { postMessage({ typ: 'jest', warstwa: z.warstwa, ms: z.ms }); continue; }
    wToku++;
    pobierz(klucz(z)).then(() => postMessage({ typ: 'jest', warstwa: z.warstwa, ms: z.ms }), () => {})
      .finally(() => { wToku--; zKolejki(); });
  }
}

onmessage = async ({ data: z }) => {
  if (z.typ === 'zapas') {
    for (const k of surowe.keys()) if (!k.startsWith(z.przebieg)) surowe.delete(k);
    kolejka = z.godziny.map((ms) => ({ przebieg: z.przebieg, warstwa: z.warstwa, ms }));
    return zKolejki();
  }
  try {
    const dane = await gotowe(z);
    postMessage({ typ: 'pole', nr: z.nr, dane }, Object.values(dane).map((t) => t.buffer));
  } catch (e) {
    postMessage({ typ: 'pole', nr: z.nr, blad: e.message });
  }
};
