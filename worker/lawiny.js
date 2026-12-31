// Stopień zagrożenia lawinowego w słowackich Tatrach, z oficjalnego pliku HZS.
// Polskiego stopnia nie podajemy: strona odsyła do komunikatu TOPR (src/lawiny.js).
const STOPNIE_EN = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };
const TATRY_SK = ['SK-01', 'SK-02', 'SK-03']; // Wysokie wschód, Wysokie zachód, Zachodnie
const MIN = 60_000;

/** Najwyższy stopień w słowackich Tatrach z biuletynu CAAML i wysokość, od której obowiązuje. */
export function zHzs({ bulletins }) {
  let wynik = null;
  for (const b of bulletins) {
    if (!b.regions.some((r) => TATRY_SK.includes(r.regionID))) continue;
    for (const d of b.dangerRatings) {
      const stopien = STOPNIE_EN[d.mainValue];
      if (!stopien) return null;
      const od = d.elevation?.lowerBound;
      if (!wynik || stopien > wynik.stopien) wynik = { stopien, powyzej: /^\d+$/.test(od) ? +od : null, od: Date.parse(b.validTime.startTime), do: Date.parse(b.validTime.endTime) };
    }
  }
  return wynik;
}

const pobierz = async (adres) => {
  const o = await fetch(adres, { signal: AbortSignal.timeout(15_000) });
  if (!o.ok) throw new Error(`${adres} ${o.status}`);
  return o;
};
export async function lawiny() {
  const teraz = Date.now();
  const dzien = (ms) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bratislava' }).format(ms);
  const hzs = async (d) => zHzs(await (await pobierz(`https://static.laviny.sk/bulletins/${d}/${d}_sk_CAAMLv6_2022.json`)).json());
  const [dzis, jutro] = await Promise.allSettled([hzs(dzien(teraz)), hzs(dzien(teraz + 24 * 60 * MIN))]);
  if (dzis.status === 'rejected') console.error('lawiny HZS', dzis.reason);
  return { sk: dzis.value ?? null, skJutro: jutro.value ?? null };
}
export const NA_ILE_LAWINY = (20 * MIN) / 1000;
