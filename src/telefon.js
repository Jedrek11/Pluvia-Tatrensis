// Telefon: mapa na cały ekran, a na dole pasek z odpowiedzią i czasem. Resztę wysuwa zwykłe przewijanie strony,
// bo mapa stoi w miejscu, a panel wjeżdża na nią od dołu. Dzięki temu działa rozpęd i powrót palcem w dół.
export const telefon = matchMedia('(max-width: 820px) and (min-height: 481px)');

/** Przestawia elementy między układem telefonu i komputera i mierzy, ile miejsca zajmuje pasek na dole. */
export function ulozTelefon({ mini, czas, szukaj, oknoMapy, scena, naPasek, naZasloniecie }) {
  const poSzukaniu = szukaj.nextElementSibling;
  let bylo = -1;
  function zmierz() {
    const wys = telefon.matches ? mini.offsetHeight + czas.offsetHeight : 0;
    if (wys === bylo) return;
    bylo = wys;
    document.documentElement.style.setProperty('--pasek', `${wys}px`);
    naPasek(wys);
  }
  function uloz() {
    if (telefon.matches) { mini.after(czas); oknoMapy.append(szukaj); } else { scena.append(czas); poSzukaniu.before(szukaj); }
    mini.disabled = !telefon.matches; // na komputerze panel jest cały czas otwarty
    zmierz();
  }
  telefon.addEventListener('change', uloz);
  const miarka = new ResizeObserver(zmierz);
  miarka.observe(mini); miarka.observe(czas);
  uloz();

  const otwarty = () => scrollY > innerHeight * 0.3;
  let zaslonieta = false;
  const zaznacz = () => {
    mini.setAttribute('aria-expanded', otwarty());
    const teraz = telefon.matches && scrollY > innerHeight - bylo - 8;
    if (teraz !== zaslonieta) { zaslonieta = teraz; naZasloniecie(teraz); }
  };
  addEventListener('scroll', zaznacz, { passive: true });
  zaznacz();
  mini.onclick = () => scrollTo({ top: otwarty() ? 0 : innerHeight - bylo, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
