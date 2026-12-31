// Co można zobaczyć na mapie i jak to opisać. Każda warstwa umie podać wartość w punkcie i swoją legendę.
import { liczba, stopnie } from './pomoc.js';
import { kolorMm, kolorTemp, kolorWiatru, kolorSumy, TEMP_OD } from './radar/kolory.js';
import { dekoduj, PROG } from './radar/siatka.js';
import { rodzajOpadu, zWody, CM_NA_MM } from './opad.js';

const RODZAJE = ['deszcz', 'deszcz ze śniegiem', 'śnieg'];
export const rodzajZPola = (pole) => (i) => RODZAJE[pole.rodzaj[i]];
/** Radar nie wie, co pada, więc pytamy temperaturę na tej wysokości. */
export const rodzajZTemperatury = (pole) => (i) => rodzajOpadu(pole.temp[i] / 10);

const wysokoscOpadu = (mm) => Math.min(100, 22 + 26 * Math.log2(1 + mm));
/** Wysokość rośnie logarytmicznie: mżawkę ma być widać, a ulewa nie może wyjść poza ramkę. */
export const slupekOpadu = (mm) => ({ wys: wysokoscOpadu(mm), kolor: kolorMm(mm) });

export const slupekSumy = (mm) => ({ wys: Math.min(100, 8 + 15 * Math.log2(1 + mm)), kolor: kolorSumy(mm) });
/** Suma w punkcie jako deszcz w mm i śnieg w cm. */
const zSumy = (p, i) => ({ deszcz: Math.max(0, (p.mm[i] - p.cm[i] / CM_NA_MM) / 10), snieg: p.cm[i] / 10 });

export const WARSTWY = {
  opad: {
    nazwa: 'Czy pada', ikona: 'deszcz',
    tekst(p, i) { const co = RODZAJE[p.rodzaj[i]]; return p.mapa[i] >= PROG ? `${co} ${zWody(dekoduj(p.mapa[i]), co)}` : 'nie pada'; },
    slupek: (g) => (g.opad >= 0.1 ? slupekOpadu(g.opad) : null),
  },
  suma: {
    nazwa: 'Ile spadnie', ikona: 'suma', pole: (p) => p.mm, od: 0,
    tekst(p, i) { const { deszcz, snieg } = zSumy(p, i); return [snieg >= 0.2 && `śnieg ${liczba(snieg)} cm`, deszcz >= 0.3 && `deszcz ${liczba(deszcz)} mm`].filter(Boolean).join(', ') || 'nic nie spadnie'; },
    krotko(p, i) { const { deszcz, snieg } = zSumy(p, i); return snieg / CM_NA_MM > deszcz ? `${WARSTWY.suma.etykieta(p, i)} śniegu` : deszcz < 0.3 ? 'nic nie spadnie' : `${WARSTWY.suma.etykieta(p, i)} deszczu`; },
    /** Na mapie jedna liczba: to, czego spadnie więcej. */
    etykieta(p, i) {
      const { deszcz, snieg } = zSumy(p, i), [v, jedn] = snieg / CM_NA_MM > deszcz ? [snieg, 'cm'] : [deszcz, 'mm'];
      return v < 0.3 ? '0' : `${v < 1 ? liczba(v) : Math.round(v)} ${jedn}`;
    },
    slupek: () => null, // słupki sumy narastają, więc liczy je oś czasu
  },
  wiatr: {
    nazwa: 'Wiatr', ikona: 'wiatr', jedn: 'km/h', progi: [20, 40, 60, 80, 100, 120], kolor: kolorWiatru,
    pole: (p) => p.porywy, od: 0, tekst: (p, i) => `wiatr do ${Math.round(p.porywy[i] * 1.2)} km/h`, etykieta: (p, i) => `${Math.round(p.porywy[i] * 1.2)}`,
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
