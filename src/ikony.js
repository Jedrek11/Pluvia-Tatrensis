// Ikony pogody są kolorowe i dwutonowe, ikony guzików rysuje jedna kreska. Barwy siedzą w stylach (--i-…), więc pasują do obu motywów.
const CHMURA = 'M7 17.5h9.5a3.8 3.8 0 0 0 .6-7.55A5.6 5.6 0 0 0 6.3 11 3.3 3.3 0 0 0 7 17.5Z';
const chmura = (dx = 0, dy = 0, klasa = 'c') => `<path class="${klasa}" d="${CHMURA}" transform="translate(${dx} ${dy})"/>`;
const wTle = (x, y) => `<path class="d" d="${CHMURA}" transform="translate(${x} ${y}) scale(.72)"/>`;
/** Kropla o promieniu 1 ze środkiem w (0, 0). Ten sam kształt mają ikony, legenda i znaki deszczu na mapie. */
export const KROPLA = 'M0-2C.5-1.1 1-.62 1 0A1 1 0 0 1-1 0C-1-.62-.5-1.1 0-2Z';
const kropla = (x, y, r = 1.75) => `<g transform="translate(${x} ${y}) rotate(14) scale(${r})"><path class="w" d="${KROPLA}"/><path class="wb" d="M-.52.12A.56.56 0 0 0-.1.56"/></g>`;
const platek = (x, y) => `<path class="f" d="M${x} ${y - 2.1}v4.2M${x - 1.82} ${y - 1.05}l3.64 2.100M${x + 1.82} ${y - 1.05}l-3.64 2.1"/>`;
const promienie = (x, y, od, ile, katy) => `<path class="p" d="${katy.map((k) => { const c = Math.cos((k * Math.PI) / 180), s = Math.sin((k * Math.PI) / 180); return `M${(x + c * od).toFixed(2)} ${(y + s * od).toFixed(2)}l${(c * ile).toFixed(2)} ${(s * ile).toFixed(2)}`; }).join('')}"/>`;
const POGODA = {
  slonce: ['Słonecznie', `${promienie(12, 12, 7.3, 2, [0, 45, 90, 135, 180, 225, 270, 315])}<circle class="s" cx="12" cy="12" r="4.9"/>`],
  ksiezyc: ['Bezchmurnie', '<path class="k" d="M19.6 14.500A8 8 0 0 1 9.5 4.400a8 8 0 1 0 10.1 10.100Z"/><path class="k" d="m17 4.2.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7Z"/>'],
  czesc: ['Trochę chmur', `${promienie(9.2, 8.8, 5.9, 1.7, [135, 180, 225, 270, 315])}<circle class="s" cx="9.2" cy="8.8" r="4"/>${chmura(1.6, 2.6)}`],
  czescNoc: ['Trochę chmur', `<path class="k" d="M14.6 9.300A5.7 5.7 0 0 1 8.1 2.700a5.7 5.7 0 1 0 6.5 6.600Z"/>${chmura(1.6, 2.6)}`],
  chmury: ['Pochmurno', `${wTle(8.3, -1.2)}${chmura(-0.6, 1.2)}`],
  mgla: ['Mgła', `${chmura(0, -4.5)}<path class="m" d="M4.5 16.500h11M18.5 16.500h1M7 20h12.5"/>`],
  deszcz: ['Deszcz', `${chmura(0, -3.6)}${kropla(8.7, 18.4, 1.85)}${kropla(14.8, 20.2, 1.85)}`],
  ulewa: ['Mocny deszcz', `${wTle(8.6, -3.6)}${chmura(0, -3.6)}${kropla(7.2, 18.2)}${kropla(12, 20.6)}${kropla(16.8, 18.2)}`],
  mieszany: ['Deszcz ze śniegiem', `${chmura(0, -3.6)}${kropla(8.6, 18.8, 1.85)}${platek(15.3, 18.8)}`],
  snieg: ['Śnieg', `${chmura(0, -3.6)}${platek(8.7, 17.6)}${platek(15, 19.2)}`],
  burza: ['Burza', `${wTle(8.6, -3.6)}${chmura(0, -3.6)}<path class="b" d="m13.2 13.2-4.4 5.200h2.900l-1.1 4.2 4.7-5.700h-3Z"/>`],
  suma: ['Ile spadnie', `<path class="c" d="M3.5 20.500c0-2.4 2.2-3.3 4-3.3 1.2-2.2 5.2-2.9 7.2-.7 2.8-.7 5.8 1 5.8 4Z"/>${kropla(8.4, 10, 2)}${platek(15.4, 8.6)}`],
  wiatr: ['Wiatr', '<path class="v" d="M3 9h10.500a2.5 2.5 0 1 0-2.4-3.200M3 13h15a2.6 2.6 0 1 1-2.5 3.300M3 17h7.500a2 2 0 1 1-1.9 2.6"/>'],
  termometr: ['Temperatura', '<path class="t" d="M9.6 13.600V5.600a2.4 2.4 0 1 1 4.8 0v8a4.5 4.5 0 1 1-4.8 0Z"/><circle class="r" cx="12" cy="17.3" r="2.7"/><path class="rr" d="M12 16.500V8.5"/>'],
};
const RYSUNKI = {
  udostepnij: ['Udostępnij', '<path d="M12 14.500V3.500M8 7l4-3.700L16 7M6 11H5v9.500h14V11h-1"/>'],
  gotowe: ['Gotowe', '<path d="m5 12.500 4.500 4.500L19 7.500"/>'],
  slonceKsiezyc: ['Motyw', '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor"/>'],
  lupa: ['Szukaj', '<circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5"/>'],
  gwiazda: ['Zapisz miejsce', '<path d="m12 3.800 2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8Z"/>'],
  ostrzezenie: ['Ostrzeżenie', '<path d="M12 4 2.800 19.500h18.400Z"/><path d="M12 10v4.500M12 17v.2"/>'],
};

export function rodzaj(kod, dzien) {
  if (kod <= 1) return dzien ? 'slonce' : 'ksiezyc';
  if (kod === 2) return dzien ? 'czesc' : 'czescNoc';
  if (kod === 3) return 'chmury';
  if (kod <= 48) return 'mgla';
  if ([56, 57, 66, 67, 68, 69].includes(kod)) return 'mieszany';
  if ((kod >= 71 && kod <= 77) || kod === 85 || kod === 86) return 'snieg';
  if (kod >= 95) return 'burza';
  return [63, 65, 81, 82].includes(kod) ? 'ulewa' : 'deszcz';
}

/** Nazwa obrazka dla godziny z prognozy. Ma mówić to samo co liczby pod nim. */
export function niebo(x) {
  const r = rodzaj(x.kod, x.dzien);
  if (!['deszcz', 'ulewa', 'snieg', 'mieszany'].includes(r) || x.opad < 0.1) return r;
  if (x.snieg > 0) return x.deszcz > 0 ? 'mieszany' : 'snieg';
  return r === 'snieg' ? 'deszcz' : r;
}

export function ikona(nazwa) {
  const [opis, tresc] = POGODA[nazwa] ?? RYSUNKI[nazwa];
  const t = document.createElement('template');
  t.innerHTML = `<svg class="ikona${nazwa in POGODA ? ' barwna' : ''}" viewBox="0 0 24 24" role="img" aria-label="${opis}"><title>${opis}</title>${tresc}</svg>`;
  return t.content.firstChild;
}
