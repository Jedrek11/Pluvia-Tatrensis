// Jedna skala barw dla mapy, osi czasu i pasków źródeł: im ciemniej, tym mocniej pada.
import { koduj, PROG } from './siatka.js';

const STOPNIE = [
  // mm/h, kolor, krycie na mapie
  [0.1, [120, 176, 232], 0.62],
  [0.3, [76, 146, 220], 0.76],
  [1, [40, 114, 201], 0.85],
  [2.5, [31, 85, 159], 0.9],
  [5, [42, 58, 134], 0.92],
  [10, [56, 35, 122], 0.94],
  [25, [59, 10, 78], 0.95],
  [60, [30, 3, 34], 0.96],
].map(([mm, rgb, a]) => [koduj(mm), rgb, a]);

function barwa(bajt) {
  let i = 1;
  while (i < STOPNIE.length - 1 && bajt > STOPNIE[i][0]) i++;
  const [b0, c0, a0] = STOPNIE[i - 1];
  const [b1, c1, a1] = STOPNIE[i];
  const f = Math.max(0, Math.min(1, (bajt - b0) / (b1 - b0)));
  return [...c0.map((v, k) => Math.round(v + (c1[k] - v) * f)), a0 + (a1 - a0) * f];
}

/** RGBA dla każdego z 256 możliwych bajtów; poniżej progu opad płynnie znika. */
export const TABLICA = (() => {
  const t = new Uint32Array(256);
  const dno = PROG / 2;
  for (let b = 1; b < 255; b++) {
    if (b < dno) continue;
    const [r, g, bl, a] = barwa(b);
    const kryje = b < PROG ? (a * (b - dno)) / (PROG - dno) : a;
    t[b] = (Math.round(kryje * 255) << 24) | (bl << 16) | (g << 8) | r;
  }
  return t;
})();

/** Opad, który widzą tylko modele, ma własny kolor, żeby nie udawał pomiaru z radaru. */
export const KOLOR_MODELU = [132, 112, 196];
export const modelRGBA = (krycie) => {
  const [r, g, b] = KOLOR_MODELU;
  return ((Math.round(krycie * 0.5 * 255) << 24) | (b << 16) | (g << 8) | r) >>> 0;
};

export function kolorMm(mmh) {
  const [r, g, b] = barwa(koduj(mmh));
  return `rgb(${r} ${g} ${b})`;
}
