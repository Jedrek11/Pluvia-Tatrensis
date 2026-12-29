// Legenda leży na mapie i pokazuje tylko tę warstwę, którą właśnie widać.
import { el, liczba } from './pomoc.js';
import { kolorMm, kolorSumy, KOLOR_MODELU } from './radar/kolory.js';
import { CM_NA_MM } from './opad.js';
import { WARSTWY } from './warstwy.js';

const PROGI = [0.1, 0.5, 2, 5, 15], PROGI_SUMY = [1, 5, 15, 40, 80];
const znak = (sciezka) => {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="znak-opadu" viewBox="0 0 16 16" aria-hidden="true"><path d="${sciezka}"/></svg>`;
  return t.content.firstChild;
};
const KROPLE = 'M6 3 4 9M12 6l-2 6';
const PLATEK = 'M8 1.5v13M2.4 4.7l11.2 6.6M13.6 4.7 2.4 11.3M6 2.8l2 1.7 2-1.7M6 13.2l2-1.7 2 1.7';

/** Te same kolory czytamy dwojako: krople to mm deszczu, płatki to cm śniegu. */
const opad = ({ snieg, modele, stacje }) => [
  el('div.legenda-deszcz', {}, znak(KROPLE), PROGI.map((mm) => el('span', { style: `--barwa:${kolorMm(mm)}` }, liczba(mm))), el('b', {}, 'mm na godz.')),
  snieg && el('div.legenda-snieg', {}, znak(PLATEK), PROGI.map((mm) => el('span', {}, liczba(mm * CM_NA_MM))), el('b', {}, 'cm na godz.')),
  modele && el('div.legenda-dodatek', {}, el('i', { style: `background:rgb(${KOLOR_MODELU} / .6)` }), 'według prognozy'),
  stacje && el('div.legenda-dodatek', {}, el('i.legenda-stacja'), 'zmierzone: pada'),
];
const suma = () => [
  el('div.legenda-deszcz', {}, znak(KROPLE), PROGI_SUMY.map((mm) => el('span', { style: `--barwa:${kolorSumy(mm)}` }, mm)), el('b', {}, 'mm')),
  el('div.legenda-snieg', {}, znak(PLATEK), PROGI_SUMY.map((mm) => el('span', {}, liczba(mm * CM_NA_MM, mm < 10 ? 1 : 0))), el('b', {}, 'cm')),
];
const pole = ({ progi, kolor, jedn, nazwa }, { stacje }) => [
  el('div.legenda-deszcz', { 'aria-label': nazwa }, progi.map((v) => el('span', { style: `--barwa:${kolor(v)}` }, String(v).replace('-', '−'))), el('b', {}, jedn)),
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
