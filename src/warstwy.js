// Co można zobaczyć na mapie i jak to opisać. Każda warstwa umie podać wartość w punkcie i swoją legendę.
import { liczba, stopnie } from './pomoc.js';
import { kolorMm, kolorTemp, kolorWiatru, TEMP_OD } from './radar/kolory.js';
import { dekoduj, PROG } from './radar/siatka.js';
import { rodzajOpadu, zWody } from './opad.js';

const RODZAJE = ['deszcz', 'deszcz ze śniegiem', 'śnieg'];
export const rodzajZPola = (pole) => (i) => RODZAJE[pole.rodzaj[i]];
/** Radar nie wie, co pada, więc pytamy temperaturę na tej wysokości. */
export const rodzajZTemperatury = (pole) => (i) => rodzajOpadu(pole.temp[i] / 10);

const wysokoscOpadu = (mm) => Math.min(100, 22 + 26 * Math.log2(1 + mm));
/** Wysokość rośnie logarytmicznie: mżawkę ma być widać, a ulewa nie może wyjść poza ramkę. */
export const slupekOpadu = (mm) => ({ wys: wysokoscOpadu(mm), kolor: kolorMm(mm) });

export const WARSTWY = {
  opad: {
    nazwa: 'Opad', ikona: 'deszcz',
    tekst(p, i) { const co = RODZAJE[p.rodzaj[i]]; return p.mapa[i] >= PROG ? `${co === 'deszcz' ? '' : `${co} `}${zWody(dekoduj(p.mapa[i]), co)}` : 'sucho'; },
    slupek: (g) => (g.opad >= 0.1 ? slupekOpadu(g.opad) : null),
  },
  wiatr: {
    nazwa: 'Wiatr', ikona: 'wiatr', jedn: 'km/h', progi: [20, 40, 60, 80, 100, 120], kolor: kolorWiatru,
    pole: (p) => p.porywy, od: 0, tekst: (p, i) => `porywy ${Math.round(p.porywy[i] * 1.2)} km/h`, etykieta: (p, i) => `${Math.round(p.porywy[i] * 1.2)}`,
    slupek: (g) => (g.porywy == null ? null : { wys: Math.min(100, 6 + g.porywy * 0.8), kolor: kolorWiatru(g.porywy) }),
  },
  temp: {
    nazwa: 'Temperatura', ikona: 'termometr', jedn: '°C', progi: [-20, -10, 0, 10, 20, 30], kolor: kolorTemp,
    pole: (p) => p.temp, od: TEMP_OD, tekst: (p, i) => `${liczba(p.temp[i] / 10)}°C`.replace('-', '−'), etykieta: (p, i) => stopnie(p.temp[i] / 10),
    slupek: (g) => ({ wys: Math.max(6, Math.min(100, 45 + g.temp * 2)), kolor: kolorTemp(g.temp) }),
  },
  chmury: {
    nazwa: 'Chmury', ikona: 'chmury', jedn: '%', progi: [25, 50, 75, 100], kolor: (v) => `rgb(var(--chmura) / ${v / 130})`,
    pole: (p) => p.chmury, od: 0, tekst: (p, i) => (p.chmury[i] < 15 ? 'czyste niebo' : `chmury ${Math.round(p.chmury[i] / 5) * 5}%`),
    slupek: (g) => (g.chmury == null ? null : { wys: Math.max(6, g.chmury), kolor: `rgb(var(--chmura) / ${0.2 + g.chmury / 160})` }),
  },
};
