// Legenda leży na mapie i pokazuje tylko tę warstwę, którą właśnie widać.
import { el, liczba } from './pomoc.js';
import { kolorMm, kolorSumy, KOLOR_MODELU } from './radar/kolory.js';
import { CM_NA_MM } from './opad.js';
import { WARSTWY } from './warstwy.js';
import { KROPLA } from './ikony.js';

const PROGI = [0.1, 0.5, 2, 5, 15], PROGI_SUMY = [1, 5, 15, 40, 80];
const znak = (rysunek) => {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="znak-opadu${rysunek === KROPLE ? ' pelny' : ''}" viewBox="0 0 16 16" aria-hidden="true">${rysunek}</svg>`;
  return t.content.firstChild;
};
const KROPLE = [[5, 6.8, 2.7], [11.2, 11, 2.7]].map(([x, y, r]) => `<path transform="translate(${x} ${y}) rotate(14) scale(${r})" d="${KROPLA}"/>`).join('');
const PLATEK = '<path d="M8 1.5v13M2.4 4.7l11.2 6.6M13.6 4.7 2.4 11.3M6 2.8l2 1.7 2-1.7M6 13.2l2-1.7 2 1.7"/>';

/** Pasek z tymi samymi barwami co mapa. Każdy kolor wypada dokładnie pod swoją liczbą. */
const rampa = (progi, kolor) => el('div.legenda-rampa', { style: `--ile:${progi.length};--rampa:linear-gradient(90deg, ${progi.map((v, i) => `${kolor(v)} ${(((i + 0.5) / progi.length) * 100).toFixed(1)}%`).join()})` });

/** Te same kolory czytamy dwojako: krople to mm deszczu, płatki to cm śniegu. */
const opad = ({ snieg, modele, stacje }) => [
  el('div.legenda-rzad', {}, znak(KROPLE), PROGI.map((mm) => el('span', {}, liczba(mm))), el('b', {}, 'mm na godz.')),
  rampa(PROGI, kolorMm),
  snieg && el('div.legenda-rzad', {}, znak(PLATEK), PROGI.map((mm) => el('span', {}, liczba(mm * CM_NA_MM))), el('b', {}, 'cm na godz.')),
  modele && el('div.legenda-dodatek', {}, el('i', { style: `background:rgb(${KOLOR_MODELU} / .6)` }), 'według prognozy'),
  stacje && el('div.legenda-dodatek', {}, el('i.legenda-stacja'), 'zmierzone: pada'),
];
const suma = () => [
  el('div.legenda-rzad', {}, znak(KROPLE), PROGI_SUMY.map((mm) => el('span', {}, mm)), el('b', {}, 'mm')),
  rampa(PROGI_SUMY, kolorSumy),
  el('div.legenda-rzad', {}, znak(PLATEK), PROGI_SUMY.map((mm) => el('span', {}, liczba(mm * CM_NA_MM, mm < 10 ? 1 : 0))), el('b', {}, 'cm')),
];
const pole = ({ progi, kolor, jedn, nazwa }, { stacje }) => [
  el('div.legenda-rzad', { 'aria-label': nazwa }, progi.map((v) => el('span', {}, String(v).replace('-', '−'))), el('b', {}, jedn)),
  rampa(progi, kolor),
  stacje && el('div.legenda-dodatek', {}, el('i.legenda-stacja', { style: `background:${kolor(progi[1])}` }), 'zmierzone'),
];

export function stworzLegende(kontener) {
  let pokazana = '';
  return (warstwa, dodatki, motyw) => {
    const klucz = JSON.stringify([warstwa, dodatki, motyw]);
    if (klucz === pokazana) return;
    pokazana = klucz;
    kontener.replaceChildren(...(warstwa === 'opad' ? opad(dodatki) : warstwa === 'suma' ? suma() : pole(WARSTWY[warstwa], dodatki)).filter(Boolean));
  };
}
