// Prognozy godzinowe dla punktu, wszystkie sprowadzone do tej samej postaci.
import { MIN } from './pomoc.js';
import { zapisano } from './siec.js';
import { podziel, CM_NA_MM } from './opad.js';

export const ZRODLA = [
  { id: 'chmi_aladin_central_europe_2km', nazwa: 'ALADIN', opis: 'Czechy (CHMI), siatka 2,3 km' },
  { id: 'dmi_harmonie_arome_europe', nazwa: 'HARMONIE', opis: 'Dania (DMI), siatka 2 km' },
  { id: 'icon_eu', nazwa: 'ICON-EU', opis: 'Niemcy (DWD), siatka 7 km' },
  { id: 'ecmwf_ifs', nazwa: 'ECMWF', opis: 'Centrum europejskie, siatka 9 km' },
  { id: 'meteofrance_arpege_europe', nazwa: 'ARPEGE', opis: 'Francja (Météo-France), siatka 11 km' },
  { id: 'gfs_global', nazwa: 'GFS', opis: 'USA (NOAA), siatka 13 km' },
];
// Bez wersji „seamless”: po swoich ok. 3 dniach dokleja ona ECMWF pod nazwą ALADIN, więc porównanie by kłamało.
const METEOBLUE = { id: 'meteoblue', nazwa: 'meteoblue', opis: 'Szwajcaria, mieszanka modeli' };

const POLA = ['temperature_2m', 'precipitation', 'snowfall', 'weather_code', 'wind_gusts_10m', 'cloud_cover', 'apparent_temperature', 'visibility', 'freezing_level_height'];

async function openMeteo({ lat, lon }, sygnal) {
  const q = new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4), timeformat: 'unixtime', timezone: 'Europe/Warsaw',
    past_hours: 24, forecast_hours: 122, hourly: [...POLA, 'is_day'].join(), models: ZRODLA.map((z) => z.id).join(),
  });
  const o = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`, { signal: sygnal });
  if (!o.ok) throw new Error(`Open-Meteo ${o.status}`);
  const { hourly: h, elevation } = await o.json();
  const zrodla = ZRODLA.map((z) => {
    const p = (pole) => h[`${pole}_${z.id}`] ?? [];
    // Open-Meteo podaje opad za minioną godzinę. My pod „20:00” chcemy to, co spadnie
    // między 20:00 a 21:00, dlatego opad i pogodę bierzemy z następnego wpisu.
    const godziny = h.time.map((t, i) => {
      const temp = p('temperature_2m')[i], opad = p('precipitation')[i + 1], kod = p('weather_code')[i + 1] ?? 3;
      return {
        ms: t * 1000, temp, opad, ...podziel(opad, p('snowfall')[i + 1], temp, kod),
        kod, porywy: p('wind_gusts_10m')[i], chmury: p('cloud_cover')[i], dzien: p('is_day')[i] !== 0,
        odczuwalna: p('apparent_temperature')[i], widzialnosc: p('visibility')[i], izoterma: p('freezing_level_height')[i],
      };
    }).filter((g) => g.temp != null && g.opad != null);
    return { ...z, godziny };
  }).filter((z) => z.godziny.length > 3);
  return { zrodla, wysokosc: elevation, zapis: zapisano(o) };
}

// Kody obrazków meteoblue (1–35) na międzynarodowe kody pogody WMO.
const PIKTO = { 22: 3, 23: 61, 24: 71, 25: 65, 26: 75, 27: 95, 28: 95, 29: 95, 30: 95, 31: 80, 32: 85, 33: 61, 34: 71, 35: 68 };
const pikto = (k) => PIKTO[k] ?? (k <= 3 ? 0 : k <= 15 ? 2 : k <= 18 ? 45 : 3);

async function meteoblue({ lat, lon }, sygnal) {
  const o = await fetch(`/api/meteoblue?lat=${lat.toFixed(2)}&lon=${lon.toFixed(2)}`, { signal: sygnal });
  if (!o.ok) return null;
  const d = await o.json();
  if (!d.dostepne) return null;
  const od = Date.now() - 24 * 60 * MIN;
  const godziny = d.time.map((t, i) => {
    const temp = d.temperature[i], opad = d.precipitation[i], kod = pikto(d.pictocode[i]);
    return {
      ms: t * 1000, temp, opad, ...podziel(opad, opad * d.snowfraction[i] * CM_NA_MM, temp, kod),
      kod, porywy: null, chmury: null, dzien: d.isdaylight[i] !== 0,
    };
  }).filter((g) => g.ms >= od && g.temp != null);
  return { ...METEOBLUE, godziny };
}

export async function prognozy(cel, sygnal) {
  const [om, mb] = await Promise.allSettled([openMeteo(cel, sygnal), meteoblue(cel, sygnal)]);
  if (sygnal.aborted) throw sygnal.reason;
  const zrodla = om.status === 'fulfilled' ? om.value.zrodla : [];
  if (mb.status === 'fulfilled' && mb.value) zrodla.splice(1, 0, mb.value);
  if (!zrodla.length) throw new Error('Brak prognoz');
  return { zrodla, wysokosc: om.value?.wysokosc ?? null, zapis: om.value?.zapis ?? null };
}
