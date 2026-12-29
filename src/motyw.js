// Noc jest domyślna, a wybór zostaje w przeglądarce. Atrybut na <html> ustawia już index.html, żeby nic nie mignęło.
import { wybierzKolory } from './radar/kolory.js';

const PASEK = { noc: '#0c1514', dzien: '#17493a' };
export const motyw = () => document.documentElement.dataset.motyw;

export function ustawMotyw(m) {
  document.documentElement.dataset.motyw = m;
  document.querySelector('meta[name="theme-color"]').content = PASEK[m];
  localStorage.setItem('pluvia-motyw', m);
  wybierzKolory(m);
}
ustawMotyw(motyw() === 'dzien' ? 'dzien' : 'noc');
