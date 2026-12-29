// Deszcz podajemy w milimetrach, śnieg w centymetrach.
import { liczba } from './pomoc.js';

/**
 * Ile cm śniegu daje 1 mm wody. Tak samo przelicza Open-Meteo, więc radar, stacje i modele
 * mówią jednym językiem. Suchy śnieg w górach bywa puszystszy i wtedy cm wychodzi więcej.
 */
export const CM_NA_MM = 0.7;

const kodSniegu = (k) => (k >= 71 && k <= 77) || k === 85 || k === 86;

/** Dzieli opad z modelu (mm wody, w tym `snieg` cm) na deszcz w mm i śnieg w cm. */
export function podziel(opad, snieg, temp, kod) {
  if (!(opad >= 0.1)) return { deszcz: 0, snieg: 0 };
  const reszta = Math.round((opad - (snieg ?? 0) / CM_NA_MM) * 10) / 10;
  // Na mrozie reszta obok śniegu to krupa i zaokrąglenia. Przy 0,1 mm zaokrąglenie potrafi ukryć cały śnieg.
  const samSnieg = snieg > 0 ? temp <= 0 || reszta < 0.1 : temp <= 0 && (opad <= 0.1 || kodSniegu(kod));
  return samSnieg ? { deszcz: 0, snieg: opad * CM_NA_MM } : { deszcz: Math.max(0, reszta), snieg: snieg ?? 0 };
}

/** Rodzaj opadu z samej temperatury, gdy nic lepszego nie wiemy. */
export const rodzajOpadu = (temp) =>
  temp == null || temp >= 2 ? 'deszcz' : temp <= 0.3 ? 'śnieg' : 'deszcz ze śniegiem';

/** Gdy model przewiduje opad, wierzymy jego podziałowi, a inaczej temperaturze. */
export function rodzajGodziny(g) {
  if (!(g?.opad >= 0.1)) return rodzajOpadu(g?.temp);
  if (g.snieg > 0) return g.deszcz > 0 ? 'deszcz ze śniegiem' : 'śnieg';
  return g.temp < 0 ? 'marznący deszcz' : 'deszcz';
}

/** „1,2 mm”, „3 cm” albo „1,2 mm + 3 cm”. */
export const ilosc = ({ deszcz, snieg }) =>
  [deszcz >= 0.1 && `${liczba(deszcz)} mm`, snieg >= 0.05 && `${liczba(snieg)} cm`].filter(Boolean).join(' + ');

/** Radar i stacje mierzą wodę, więc centymetry śniegu są tu przybliżone. */
export const zWody = (mm, co, na = '') =>
  co === 'śnieg' ? `ok. ${liczba(Math.max(0.1, mm * CM_NA_MM))} cm${na}` : `${liczba(mm)} mm${na}`;
