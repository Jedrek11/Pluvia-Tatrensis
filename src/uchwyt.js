// Uchwyt osi czasu: żeton z pogodą i godziną, który łapie się palcem albo myszką i ciągnie po torze.
// Klawiatura i czytniki ekranu dalej używają zwykłego suwaka <input type="range">, żeton jest tylko dla ręki.
import { el } from './pomoc.js';
import { ikona } from './ikony.js';

const KLUCZ = 'pluvia-suwak'; // kto raz przesunął suwak, temu nie trzeba już podpowiadać
const znaSuwak = () => { try { return localStorage.getItem(KLUCZ) === 'tak'; } catch { return true; } };

/** ile(): liczba kroków, numer(): obecny krok, wybierz(i), wazny(i): czy tu mocniej drgnąć, naChwyt(): ktoś złapał. */
export function stworzUchwyt(tor, { ile, numer, wybierz, wazny, naChwyt }) {
  const obrazek = el('span.uchwyt-ikona'), napis = el('span.uchwyt-czas');
  const uchwyt = el('div.uchwyt', { 'aria-hidden': 'true' },
    el('div.uchwyt-cialo.na-jasnym', {}, el('i.grot.lewy'), el('span.uchwyt-srodek', {}, obrazek, napis), el('i.grot.prawy')));
  tor.append(uchwyt);
  if (!znaSuwak()) tor.classList.add('zacheca');

  let chwyt = null, coWidac = '', prostuj;
  const ustawX = (x) => tor.style.setProperty('--x', x);
  const naMiejsce = () => ustawX(numer() / Math.max(1, ile() - 1));

  /** Środek żetonu pod palcem. Za końcem toru żeton stawia opór jak gumka. */
  function prowadz(srodek) {
    const r = tor.getBoundingClientRect(), polowa = uchwyt.offsetWidth / 2, droga = r.width - 2 * polowa, px = srodek - r.left - polowa;
    const guma = (d) => 12 * (1 - Math.exp(-d / 50));
    ustawX((px < 0 ? -guma(-px) : px > droga ? droga + guma(px - droga) : px) / droga);
    const i = Math.max(0, Math.min(ile() - 1, Math.round(px / droga * (ile() - 1))));
    if (i === numer()) return;
    wybierz(i);
    if (chwyt?.dotyk) drgnij(wazny(i));
  }
  let ostatnie = 0;
  function drgnij(mocno) {
    const t = performance.now();
    if (!mocno && t - ostatnie < 40) return;
    ostatnie = t;
    navigator.vibrate?.(mocno ? 22 : 8); // iPhone tego nie umie, wtedy po prostu nic się nie dzieje
  }
  /** Żeton odchyla się w biegu i prostuje, gdy ręka zwolni. */
  function pochyl(e) {
    const dt = e.timeStamp - chwyt.t;
    if (dt > 0) tor.style.setProperty('--pochyl', `${Math.max(-13, Math.min(13, (chwyt.x - e.clientX) / dt * 11)).toFixed(1)}deg`);
    chwyt.x = e.clientX; chwyt.t = e.timeStamp;
    clearTimeout(prostuj);
    prostuj = setTimeout(() => tor.style.setProperty('--pochyl', '0deg'), 70);
  }

  tor.addEventListener('pointerdown', (e) => {
    if (e.button || chwyt) return;
    const r = uchwyt.getBoundingClientRect(), naZetonie = e.clientX >= r.left && e.clientX <= r.right;
    chwyt = { id: e.pointerId, dotyk: e.pointerType === 'touch', x0: e.clientX, x: e.clientX, t: e.timeStamp, dx: naZetonie ? e.clientX - r.left - r.width / 2 : 0, naZetonie, przed: numer(), ruszyl: false };
    tor.setPointerCapture(e.pointerId);
    if (naZetonie) tor.classList.add('trzymany');
    naChwyt();
  });
  tor.addEventListener('pointermove', (e) => {
    if (e.pointerId !== chwyt?.id) return;
    if (!chwyt.ruszyl) {
      if (Math.abs(e.clientX - chwyt.x0) < 4) return;
      chwyt.ruszyl = true;
      // Palec obok żetonu: niech żeton dobiegnie, zamiast przeskoczyć.
      if (!chwyt.naZetonie) { tor.classList.add('trzymany', 'dogania'); setTimeout(() => tor.classList.remove('dogania'), 160); }
      tor.classList.remove('zacheca');
      try { localStorage.setItem(KLUCZ, 'tak'); } catch {}
    }
    pochyl(e);
    prowadz(e.clientX - chwyt.dx);
  });
  function pusc(e) {
    if (e.pointerId !== chwyt?.id) return;
    const { ruszyl, naZetonie, przed } = chwyt;
    chwyt = null;
    tor.classList.remove('trzymany', 'dogania');
    tor.style.setProperty('--pochyl', '0deg');
    // Palec, który zaczął na torze, ale pociągnął panel w górę, nie ma zmieniać godziny.
    if (e.type === 'pointercancel') { if (numer() !== przed) wybierz(przed); } else if (!ruszyl && !naZetonie) prowadz(e.clientX);
    naMiejsce();
  }
  tor.addEventListener('pointerup', pusc);
  tor.addEventListener('pointercancel', pusc);

  return {
    /** o: {czas, ikona, stan} wybranej chwili */
    ustaw(o) {
      if (!chwyt?.ruszyl) naMiejsce();
      napis.textContent = o.czas;
      uchwyt.dataset.stan = o.stan ?? '';
      const ciemny = o.stan === 'pada' || o.stan === 'moze';
      uchwyt.firstChild.classList.toggle('na-ciemnym', ciemny); uchwyt.firstChild.classList.toggle('na-jasnym', !ciemny);
      uchwyt.classList.toggle('poczatek', numer() === 0);
      uchwyt.classList.toggle('koniec', numer() === ile() - 1);
      // Słowo, na które najeżdża żeton, znika w całości zamiast wystawać kawałkiem.
      const x = numer() / Math.max(1, ile() - 1);
      tor.classList.toggle('na-bylo', x < 0.38);
      tor.classList.toggle('na-bedzie', x > 0.62);
      if (coWidac === (o.ikona ?? '')) return;
      coWidac = o.ikona ?? '';
      obrazek.replaceChildren(...(coWidac ? [ikona(coWidac)] : []));
    },
  };
}
