// Oś czasu: od godziny wstecz do godziny naprzód. Ścieżka suwaka jest jednocześnie wykresem
// opadu w wybranym miejscu, więc jednym ruchem widać i mapę, i to, kiedy zacznie padać.
import { el, godzina, liczba, MIN } from './pomoc.js';
import { dekoduj, PROG } from './radar/siatka.js';
import { kolorMm, KOLOR_MODELU } from './radar/kolory.js';
import { CM_NA_MM, zWody } from './opad.js';

const KROK = 5 * MIN;
const ILE = 25;
export const SRODEK = 12;

const PROGI = [0.1, 0.5, 2, 5, 15];
const znak = (sciezka) => {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="znak-opadu" viewBox="0 0 16 16" aria-hidden="true"><path d="${sciezka}"/></svg>`;
  return t.content.firstChild;
};
const KROPLE = 'M6 3 4 9M12 6l-2 6';
const PLATEK = 'M8 1.5v13M2.4 4.7l11.2 6.6M13.6 4.7 2.4 11.3M6 2.8l2 1.7 2-1.7M6 13.2l2-1.7 2 1.7';
/** Te same kolory czytamy dwojako: krople to mm deszczu, płatki to cm śniegu. */
const legenda = () => el('div.legenda', { role: 'img', 'aria-label': 'Kolory opadu: deszcz od 0,1 do 15 milimetrów na godzinę, śnieg od 0,1 do 10,5 centymetra na godzinę' },
  el('div.legenda-deszcz', {}, znak(KROPLE), PROGI.map((mm) => el('span', { style: `--barwa:${kolorMm(mm)}` }, liczba(mm))), el('b', {}, 'mm/h')),
  el('div.legenda-snieg', { hidden: true }, znak(PLATEK), PROGI.map((mm) => el('span', {}, liczba(mm * CM_NA_MM))), el('b', {}, 'cm/h')),
  el('div.legenda-modele', { hidden: true }, el('i', { style: `background:rgb(${KOLOR_MODELU.join(' ')} / .6)` }), 'widzą tylko modele'));

export function stworzOs(kontener, { naZmiane }) {
  let teraz = 0, wybrany = SRODEK, gra = null, sloty = [];

  const graj = el('button.graj', { type: 'button', 'aria-label': 'Odtwórz dwie godziny', onclick: () => (gra ? stop() : start()) });
  const czas = el('output.czas-wybrany');
  const opis = el('span.czas-opis');
  const slupki = el('div.slupki', { 'aria-hidden': 'true' });
  const suwak = el('input.suwak', { type: 'range', min: 0, max: ILE - 1, step: 1, value: SRODEK, 'aria-label': 'Czas na mapie' });
  suwak.addEventListener('input', () => { stop(); wybierz(+suwak.value); });
  const skok = (nazwa, i) => {
    const kiedy = el('span.skok-czas');
    const b = el('button.skok', { type: 'button', onclick: () => { stop(); wybierz(i); } }, el('span.skok-nazwa', {}, nazwa), kiedy);
    return { b, kiedy, i };
  };
  const skoki = [skok('1 h temu', 0), skok('Teraz', SRODEK), skok('Za 1 h', ILE - 1)];
  const kolumny = Array.from({ length: ILE }, () => el('div.slupek', {}, el('i')));
  slupki.append(...kolumny);
  kontener.append(
    el('div.czas-gora', {}, graj, el('div.czas-napis', {}, czas, opis), legenda()),
    el('div.tor', {}, slupki, suwak),
    el('div.skoki', {}, skoki.map((s) => s.b)),
  );

  const msSlotu = (i) => teraz + (i - SRODEK) * KROK;

  function opisz() {
    const s = sloty[wybrany];
    const min = (wybrany - SRODEK) * 5;
    const wzgledem = min === 0 ? 'teraz' : min < 0 ? `${min === -60 ? '1 h' : `${-min} min`} temu` : `za ${min === 60 ? '1 h' : `${min} min`}`;
    const mm = s?.punkt ? dekoduj(s.punkt.bajt) : null;
    const pada = !s ? 'wczytuję mapę' : !s.punkt ? 'poza zasięgiem radaru'
      : s.punkt.bajt < PROG && s.model ? `radar nic nie widzi, modele dają ${s.co} ${zWody(s.model, s.co, '/h')}`
      : s.punkt.bajt >= PROG ? `w celu ${s.co === 'deszcz' ? '' : `${s.co} `}${zWody(mm, s.co, '/h')}` : s.gory ? 'radar nic nie widzi' : 'w celu sucho'; // w górach pusty radar to jeszcze nie sucho
    czas.textContent = godzina(msSlotu(wybrany));
    opis.textContent = `${wzgledem}, ${s?.prognoza ? 'prognoza z ruchu opadów' : 'pomiar radaru'}, ${pada}`;
    suwak.setAttribute('aria-valuetext', `${czas.textContent}, ${opis.textContent}`);
  }

  function wybierz(i) {
    wybrany = i;
    suwak.value = i;
    kolumny.forEach((k, n) => k.classList.toggle('wybrany', n === i));
    skoki.forEach((s) => s.b.setAttribute('aria-pressed', s.i === i));
    opisz();
    naZmiane(msSlotu(i));
  }

  function start() {
    graj.classList.add('gra'); graj.setAttribute('aria-label', 'Zatrzymaj');
    let i = wybrany >= ILE - 1 ? 0 : wybrany;
    const tik = () => {
      wybierz(i);
      const postoj = i === SRODEK || i === ILE - 1 ? 900 : 170;
      i = (i + 1) % ILE;
      gra = setTimeout(tik, postoj);
    };
    tik();
  }
  function stop() {
    clearTimeout(gra); gra = null;
    graj.classList.remove('gra'); graj.setAttribute('aria-label', 'Odtwórz dwie godziny');
  }

  return {
    /** sloty: tablica 25 wpisów {punkt, prognoza} albo null, gdy mapy jeszcze nie ma. */
    dane(nowyTeraz, noweSloty) {
      teraz = nowyTeraz; sloty = noweSloty;
      skoki.forEach((s) => (s.kiedy.textContent = godzina(msSlotu(s.i))));
      kolumny.forEach((k, i) => {
        const s = sloty[i], pada = s?.punkt && s.punkt.bajt >= PROG;
        k.classList.toggle('przewidziany', Boolean(s?.prognoza));
        k.classList.toggle('pusty', !s?.punkt);
        k.classList.toggle('mokry', Boolean(pada));
        const mm = pada ? dekoduj(s.punkt.bajt) : s?.model || 0;
        k.classList.toggle('z-modelu', !pada && mm > 0);
        // Wysokość rośnie logarytmicznie: mżawkę ma być widać, a ulewa nie może wyjść poza ramkę.
        k.firstChild.style.height = mm ? `${Math.min(100, 22 + 26 * Math.log2(1 + mm))}%` : '';
        k.firstChild.style.backgroundColor = pada ? kolorMm(mm) : mm ? `rgb(${KOLOR_MODELU.join(' ')})` : '';
      });
      opisz();
    },
    pokazModele(tak) { kontener.querySelector('.legenda-modele').hidden = !tak; },
    pokazSnieg(tak) { kontener.querySelector('.legenda-snieg').hidden = !tak; },
    wybrany: () => msSlotu(wybrany),
    wybierz,
  };
}
