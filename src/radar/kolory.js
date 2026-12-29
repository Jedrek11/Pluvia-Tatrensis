// Skale barw mapy, osi czasu i pasków. Każda ma wersję na dzień i na noc: w dzień mocniejszy opad
// jest ciemniejszy, w nocy jaśniejszy, więc w obu motywach najbardziej rzuca się w oczy to, co ważne.
import { koduj, PROG } from './siatka.js';

const OPAD = {
  // mm/h, kolor, krycie na mapie
  dzien: [
    [0.1, [120, 176, 232], 0.62], [0.3, [76, 146, 220], 0.76], [1, [40, 114, 201], 0.85], [2.5, [31, 85, 159], 0.9],
    [5, [42, 58, 134], 0.92], [10, [56, 35, 122], 0.94], [25, [59, 10, 78], 0.95], [60, [30, 3, 34], 0.96],
  ],
  noc: [
    [0.1, [42, 98, 178], 0.6], [0.3, [46, 122, 214], 0.74], [1, [62, 160, 242], 0.84], [2.5, [104, 198, 250], 0.9],
    [5, [160, 228, 250], 0.93], [10, [226, 248, 240], 0.95], [25, [255, 236, 150], 0.96], [60, [255, 190, 92], 0.97],
  ],
};
// Zero stopni jest w środku skali, bo to ono decyduje o śniegu, lodzie i odwilży.
const TEMP = [
  [-30, [104, 58, 168]], [-20, [84, 84, 206]], [-10, [58, 134, 222]], [-4, [116, 184, 236]], [-0.5, [208, 230, 240]],
  [0.5, [244, 240, 222]], [5, [248, 224, 156]], [12, [246, 182, 86]], [20, [234, 116, 60]], [30, [196, 46, 58]], [38, [128, 18, 60]],
];
const WIATR = {
  // km/h; od 60 km/h na grani trudno iść, od 90 robi się niebezpiecznie
  dzien: [[0, [226, 236, 232], 0], [15, [176, 214, 204], 0.45], [35, [96, 176, 164], 0.68], [60, [232, 196, 84], 0.78], [90, [228, 116, 48], 0.84], [120, [190, 34, 58], 0.88], [160, [110, 14, 72], 0.92]],
  noc: [[0, [24, 48, 48], 0], [15, [26, 78, 80], 0.5], [35, [38, 138, 128], 0.66], [60, [226, 190, 82], 0.72], [90, [236, 118, 50], 0.8], [120, [214, 44, 70], 0.86], [160, [232, 90, 168], 0.9]],
};
const CHMURY = {
  dzien: [[0, [96, 112, 120], 0], [30, [104, 118, 126], 0.12], [70, [112, 124, 132], 0.36], [100, [104, 116, 124], 0.56]],
  noc: [[0, [190, 206, 210], 0], [30, [190, 206, 210], 0.1], [70, [196, 210, 214], 0.36], [100, [208, 220, 222], 0.6]],
};

// Suma opadu od teraz, w mm wody: te same barwy co opad, ale rozciągnięte na całe dni.
const SUMA = Object.fromEntries(Object.entries(OPAD).map(([m, s]) => [m, [[0.3, s[0][1], 0], ...[1, 3, 8, 15, 30, 50, 80, 130].map((mm, i) => [mm, s[i][1], s[i][2] * 0.94])]]));

function barwa(skala, v) {
  let i = 1;
  while (i < skala.length - 1 && v > skala[i][0]) i++;
  const [v0, c0, a0 = 0.84] = skala[i - 1], [v1, c1, a1 = 0.84] = skala[i];
  const f = Math.max(0, Math.min(1, (v - v0) / (v1 - v0)));
  return [...c0.map((x, k) => Math.round(x + (c1[k] - x) * f)), a0 + (a1 - a0) * f];
}
const rgba = ([r, g, b], a) => ((Math.round(a * 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;
const zeSkali = (ile, skala, naWartosc) => Uint32Array.from({ length: ile }, (_, i) => {
  const [r, g, b, a] = barwa(skala, naWartosc(i));
  return rgba([r, g, b], a);
});

export const TEMP_OD = -500; // dziesiąte stopnia pod indeksem 0
/** RGBA dla każdej możliwej wartości pola; opad poniżej progu płynnie znika. */
export let TABLICE = {};
/** Opad, który widzą tylko modele, ma własny kolor, żeby nie udawał pomiaru z radaru. */
export let KOLOR_MODELU = '';
let opad = [], wiatr = [], suma = [], rgbModelu = [];

export function wybierzKolory(motyw) {
  opad = OPAD[motyw].map(([mm, rgb, a]) => [koduj(mm), rgb, a]);
  wiatr = WIATR[motyw];
  suma = SUMA[motyw];
  rgbModelu = motyw === 'noc' ? [164, 134, 232] : [132, 112, 196];
  KOLOR_MODELU = rgbModelu.join(' ');
  const dno = PROG / 2;
  TABLICE = {
    opad: Uint32Array.from({ length: 256 }, (_, b) => {
      if (b < dno || b === 255) return 0;
      const [r, g, bl, a] = barwa(opad, b);
      return rgba([r, g, bl], b < PROG ? (a * (b - dno)) / (PROG - dno) : a);
    }),
    temp: zeSkali(1000, TEMP, (i) => (i + TEMP_OD) / 10),
    wiatr: zeSkali(256, wiatr, (b) => b * 1.2), // bajt = 1/3 m/s
    chmury: zeSkali(256, CHMURY[motyw], (b) => b),
    suma: zeSkali(1500, suma, (i) => i / 10), // dziesiąte mm
  };
}
wybierzKolory('noc');

export const modelRGBA = (krycie) => rgba(rgbModelu, krycie * 0.5);
const css = ([r, g, b]) => `rgb(${r} ${g} ${b})`;
export const kolorMm = (mmh) => css(barwa(opad, koduj(mmh)));
export const kolorSumy = (mm) => css(barwa(suma, mm));
export const kolorTemp = (t) => css(barwa(TEMP, t));
// Krzywa temperatury leży na gładkim tle, więc zero nie może być na niej białe.
const CIEPLO = [[-20, [116, 104, 226]], [-8, [82, 130, 236]], [0, [64, 170, 222]], [7, [62, 186, 146]], [15, [226, 176, 58]], [25, [236, 112, 66]], [35, [206, 48, 72]]];
export const kolorCiepla = (t) => css(barwa(CIEPLO, t));
export const kolorWiatru = (kmh) => css(barwa(wiatr, Math.max(15, kmh)));
