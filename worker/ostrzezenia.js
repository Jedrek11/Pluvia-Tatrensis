// Ostrzeżenia IMGW i SHMÚ z europejskiego systemu MeteoAlarm: oba kraje w jednym formacie i z nazwami powiatów.
const KANALY = { PL: 'poland', SK: 'slovakia' };
const MIN = 60_000;

/** Rodzaje według numeracji MeteoAlarm. */
const RODZAJE = {
  1: 'Silny wiatr', 2: 'Śnieg lub oblodzenie', 3: 'Burze', 4: 'Gęsta mgła', 5: 'Upał', 6: 'Silny mróz',
  9: 'Lawiny', 10: 'Intensywny deszcz', 12: 'Wezbrania rzek', 13: 'Deszcz i wezbrania',
};
function nazwa(typ, zdarzenie) {
  const z = zdarzenie.toLowerCase();
  if (typ === 1 && z.includes('hor')) return 'Silny wiatr w górach';
  if (/poľadovic|gołoled|marzn/.test(z)) return 'Gołoledź';
  if (/oblodz|námraz/.test(z)) return 'Oblodzenie';
  if (/zawiej|zamie|závej|snehov[ýé]ch jaz/.test(z)) return 'Zawieje i zamiecie';
  if (/sneže|śnieg/.test(z) && typ === 2) return 'Intensywny śnieg';
  if (/roztop|odwil/.test(z)) return 'Roztopy';
  return RODZAJE[typ] ?? zdarzenie;
}

/** Same potrzebne pola; ostrzeżenia odwołane i minione pomijamy. */
export function uprosc(kraj, warnings, teraz) {
  const lista = [];
  for (const { alert } of warnings) {
    if (alert.msgType === 'Cancel') continue;
    const i = alert.info.find((x) => x.language.startsWith(kraj.toLowerCase())) ?? alert.info[0];
    const p = Object.fromEntries(i.parameter.map((x) => [x.valueName, x.value]));
    const stopien = parseInt(p.awareness_level, 10) - 1, typ = parseInt(p.awareness_type, 10);
    const od = Date.parse(i.onset ?? i.effective), koniec = Date.parse(i.expires);
    if (!(stopien >= 1) || !(koniec > teraz)) continue;
    const kmh = i.description.match(/(\d{2,3})\s*[-–]\s*(\d{2,3})\s*km\/h/) ?? i.description.match(/do\s+(\d{2,3})\s*km\/h/);
    for (const a of i.area) {
      const kod = a.geocode.find((g) => g.valueName === 'EMMA_ID')?.value;
      if (!/^(PL\d{4}|SK\d{3})$/.test(kod)) continue; // bez stref morskich, które nie są powiatami
      lista.push({
        kod, obszar: a.areaDesc.replace(/^.*powiat\s+/, ''), nazwa: nazwa(typ, i.event), typ, stopien, od, do: koniec,
        wiatr: typ === 1 && kmh ? kmh.slice(1).filter(Boolean).map(Number) : null,
        opis: i.description.replace(/\s+/g, ' ').trim(),
      });
    }
  }
  return lista;
}

export async function ostrzezenia() {
  const teraz = Date.now();
  const wyniki = await Promise.allSettled(Object.entries(KANALY).map(async ([kraj, kanal]) => {
    const o = await fetch(`https://feeds.meteoalarm.org/api/v1/warnings/feeds-${kanal}`, { signal: AbortSignal.timeout(20_000) });
    if (!o.ok) throw new Error(`MeteoAlarm ${kraj} ${o.status}`);
    return uprosc(kraj, (await o.json()).warnings, teraz);
  }));
  for (const w of wyniki) if (w.status === 'rejected') console.error('ostrzeżenia', w.reason);
  if (wyniki.every((w) => w.status === 'rejected')) throw new Error('MeteoAlarm milczy');
  return { braki: Object.keys(KANALY).filter((_, i) => wyniki[i].status === 'rejected'), lista: wyniki.flatMap((w) => w.value ?? []) };
}
export const NA_ILE = (10 * MIN) / 1000;
