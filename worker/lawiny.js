// Stopień zagrożenia lawinowego: polskie Tatry ze strony TOPR, słowackie z oficjalnego pliku HZS.
// Chodzi o bezpieczeństwo, więc wolimy nie podać nic (strona pokaże wtedy sam link), niż podać źle.
export const NAZWY_STOPNI = ['', 'niski', 'umiarkowany', 'znaczny', 'wysoki', 'bardzo wysoki'];
const STOPNIE_EN = { low: 1, moderate: 2, considerable: 3, high: 4, very_high: 5 };
const TATRY_SK = ['SK-01', 'SK-02', 'SK-03']; // Wysokie wschód, Wysokie zachód, Zachodnie
const MIN = 60_000;

/** „2026-12-30 20:00” w czasie polskim na milisekundy. */
export function zPolskiego(tekst) {
  const m = tekst.match(/(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/);
  if (!m) return NaN;
  const utc = Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5]);
  const strefa = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Warsaw', timeZoneName: 'longOffset' }).formatToParts(utc).find((p) => p.type === 'timeZoneName').value;
  return utc - Number(strefa.match(/\+(\d\d)/)?.[1] ?? 0) * 60 * MIN;
}

/** Czyta stopień ze strony TOPR. Zwraca null, gdy cokolwiek się nie zgadza. */
export function zTopr(html) {
  const tekst = html.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&#8211;|&ndash;/g, '–').replace(/&nbsp;|\s+/g, ' ');
  const wszystkie = [...tekst.matchAll(/Stopień zagrożenia: (?=\d)([^:]{0,40})/g)];
  const stopnie = wszystkie.map(([, t]) => t.match(/^([1-5]) ?[–-] ?(bardzo wysoki|niski|umiarkowany|znaczny|wysoki)(?= |$)/));
  // Liczba i słowo muszą mówić to samo; inny zapis (np. osobno rano i po południu) to dla nas za mało pewne.
  if (!stopnie.length || stopnie.some((s) => !s || NAZWY_STOPNI[s[1]] !== s[2])) return null;
  const terminy = [...tekst.matchAll(/Obowiązuje do:? (\d{4}-\d\d-\d\d \d\d:\d\d)/g)].map((m) => zPolskiego(m[1]));
  if (!terminy.length || terminy.some(Number.isNaN)) return null;
  const tendencja = tekst.match(/tendencja (rosnąca|malejąca|stała|bez zmian)/)?.[1] ?? null;
  return { stopien: Math.max(...stopnie.map((s) => +s[1])), do: Math.min(...terminy), tendencja };
}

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
  const [topr, dzis, jutro] = await Promise.allSettled([
    pobierz('https://lawiny.topr.pl/').then(async (o) => zTopr(await o.text())), hzs(dzien(teraz)), hzs(dzien(teraz + 24 * 60 * MIN)),
  ]);
  if (topr.status === 'rejected') console.error('lawiny TOPR', topr.reason);
  if (dzis.status === 'rejected') console.error('lawiny HZS', dzis.reason);
  return { pl: topr.value ?? null, sk: dzis.value ?? null, skJutro: jutro.value ?? null };
}
export const NA_ILE_LAWINY = (20 * MIN) / 1000;
