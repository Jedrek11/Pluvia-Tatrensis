// Ikony pogody rysowane jedną kreską, żeby pasowały do napisów.
const CHMURA = 'M7 17.5h9.5a3.8 3.8 0 0 0 .6-7.55A5.6 5.6 0 0 0 6.3 11 3.3 3.3 0 0 0 7 17.5Z';
const WYZEJ = 'M7 14h9.5a3.8 3.8 0 0 0 .6-7.55A5.6 5.6 0 0 0 6.3 7.5 3.3 3.3 0 0 0 7 14Z';
const RYSUNKI = {
  slonce: ['Słonecznie', '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>'],
  ksiezyc: ['Bezchmurnie', '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z"/>'],
  czesc: ['Częściowe zachmurzenie', `<path d="M8.5 5V3.2M4.4 6.8 3.1 5.5M12.6 6.8l1.3-1.3M5.2 10.6A3.6 3.6 0 0 1 11 7.2"/><path d="${CHMURA}" transform="translate(1.5 2)"/>`],
  czescNoc: ['Częściowe zachmurzenie', `<path d="M10.5 6.5A4.6 4.6 0 0 1 6 2.6a4.6 4.6 0 0 0-1.7 7.8"/><path d="${CHMURA}" transform="translate(1.5 2)"/>`],
  chmury: ['Pochmurno', `<path d="${CHMURA}" transform="translate(0 -1)"/>`],
  mgla: ['Mgła', '<path d="M4 8h12M7 12h13M4 16h10M17 16h3"/>'],
  deszcz: ['Deszcz', `<path d="${WYZEJ}"/><path d="m9.5 17-1 3M14.5 17l-1 3"/>`],
  ulewa: ['Mocny deszcz', `<path d="${WYZEJ}"/><path d="m8 17-1.3 4M12 17l-1.3 4M16 17l-1.3 4"/>`],
  mieszany: ['Deszcz ze śniegiem', `<path d="${WYZEJ}"/><path d="m9 17-1 3"/><path d="M14.5 17v3.4M13 17.9l3 1.7M16 17.9l-3 1.7"/>`],
  snieg: ['Śnieg', `<path d="${WYZEJ}"/><path d="M8.5 17v3.4M7 17.9l3 1.7M10 17.9l-3 1.7M15 17v3.4M13.5 17.9l3 1.7M16.5 17.9l-3 1.7"/>`],
  suma: ['Suma opadu', '<path d="M4 20h16M6 16.500h12M8.500 13h7"/><path d="M12 3v6.500M9.200 4.600l5.600 3.300M14.800 4.600 9.200 7.900"/>'],
  udostepnij: ['Udostępnij', '<path d="M12 14.500V3.500M8 7l4-3.700L16 7M6 11H5v9.500h14V11h-1"/>'],
  gotowe: ['Gotowe', '<path d="m5 12.500 4.500 4.500L19 7.500"/>'],
  wiatr: ['Wiatr', '<path d="M3 9h10.500a2.500 2.500 0 1 0-2.400-3.200M3 13h15a2.600 2.600 0 1 1-2.500 3.300M3 17h7.500a2 2 0 1 1-1.900 2.600"/>'],
  termometr: ['Temperatura', '<path d="M10 14.200V5.500a2 2 0 1 1 4 0v8.700a4 4 0 1 1-4 0Z"/><path d="M12 9v8.500M16.500 6h2M16.500 9h2"/>'],
  slonceKsiezyc: ['Motyw', '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor"/>'],
  lupa: ['Szukaj', '<circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5"/>'],
  gwiazda: ['Zapisz miejsce', '<path d="m12 3.800 2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8Z"/>'],
  ostrzezenie: ['Ostrzeżenie', '<path d="M12 4 2.800 19.500h18.400Z"/><path d="M12 10v4.500M12 17v.2"/>'],
  burza: ['Burza', `<path d="${WYZEJ}"/><path d="m12.5 15.5-2.5 3.2h3.5L11 22"/>`],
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
  const [opis, tresc] = RYSUNKI[nazwa];
  const t = document.createElement('template');
  t.innerHTML = `<svg class="ikona" viewBox="0 0 24 24" role="img" aria-label="${opis}"><title>${opis}</title>${tresc}</svg>`;
  return t.content.firstChild;
}
