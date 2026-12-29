// Oś czasu. W trybie „godzina” to 25 klatek radaru co 5 minut, w trybie „dni” godziny modelu na trzy dni.
// Ścieżka suwaka jest jednocześnie wykresem w wybranym miejscu, więc jednym ruchem widać i mapę, i liczby.
import { el } from './pomoc.js';
import { stworzUchwyt } from './uchwyt.js';

export function stworzOs(kontener, { naZmiane, naTryb, naOpis }) {
  let uklad = null, wybrany = 0, gra = null, kolumny = [];

  const graj = el('button.graj', { type: 'button', 'aria-label': 'Odtwórz', onclick: () => (gra ? stop() : start()) });
  const czas = el('output.czas-wybrany');
  const opis = el('span.czas-opis');
  const slupki = el('div.slupki', { 'aria-hidden': 'true' });
  const suwak = el('input.suwak', { type: 'range', min: 0, step: 1, 'aria-label': 'Czas na mapie' });
  suwak.addEventListener('input', () => { stop(); wybierz(+suwak.value); });
  const tor = el('div.tor', {}, el('div.tor-tlo', { 'aria-hidden': 'true' }, slupki, el('span.tor-slowo.bylo', {}, 'było'), el('span.tor-slowo.bedzie', {}, 'będzie')), suwak);
  const skoki = el('div.skoki');
  const obieNazwy = (dluga, krotka) => (krotka ? [el('span.dlugi', {}, dluga), el('span.krotki', {}, krotka)] : dluga);
  const tryby = [['godzina', 'Najbliższa godzina', 'Godzina'], ['dni', 'Na 3 dni']].map(([id, nazwa, krotka]) =>
    el('button', { type: 'button', 'data-tryb': id, onclick: () => { stop(); naTryb(id); } }, obieNazwy(nazwa, krotka)));
  kontener.append(
    el('div.czas-gora', {}, graj, el('div.czas-napis', {}, czas, opis), el('div.tryby', { role: 'group', 'aria-label': 'Zakres czasu' }, tryby)),
    tor,
    skoki,
  );
  const uchwyt = stworzUchwyt(tor, {
    ile: () => uklad?.ms.length ?? 1, numer: () => wybrany, wybierz: (i) => wybierz(i), naChwyt: () => stop(),
    wazny: (i) => uklad.tryb === 'dni' ? uklad.skoki.some((s) => s.od === i) : uklad.skoki.some((s) => s.i === i),
  });

  function opisz() {
    const o = uklad.opis(wybrany);
    czas.textContent = o.czas;
    opis.textContent = o.opis;
    suwak.setAttribute('aria-valuetext', `${o.czas}, ${o.opis}`);
    uchwyt.ustaw(o);
    naOpis(o);
  }

  function wybierz(i) {
    wybrany = Math.max(0, Math.min(uklad.ms.length - 1, i));
    suwak.value = wybrany;
    faluj();
    [...skoki.children].forEach((b, n) => { const s = uklad.skoki[n]; b.setAttribute('aria-pressed', wybrany >= s.od && wybrany < s.do); });
    opisz();
    return naZmiane(uklad.ms[wybrany]);
  }

  /** Kropki obok żetonu unoszą się jak fala przy łódce. Słupki stoją, bo ich wysokość coś znaczy. */
  function faluj() {
    const krok = 24 / Math.max(1, kolumny.length - 1); // odstęp słupków względem osi z 25 klatkami
    kolumny.forEach((k, n) => k.style.setProperty('--fala', Math.max(0, 1 - Math.max(0, Math.abs(n - wybrany) * krok - 3.5) / 3.5).toFixed(2)));
  }

  function start() {
    kontener.classList.add('gra');
    kontener.style.setProperty('--tempo', `${uklad.tempo}ms`);
    graj.classList.add('gra'); graj.setAttribute('aria-label', 'Zatrzymaj');
    const ta = (gra = {});
    let i = wybrany >= uklad.ms.length - 1 ? 0 : wybrany;
    const tik = async () => {
      // Czekamy na klatkę z modelu, żeby mapa nie zostawała w tyle za zegarem.
      const poczatek = performance.now();
      await Promise.race([wybierz(i), new Promise((r) => setTimeout(r, 4000))]);
      if (gra !== ta) return;
      const postoj = i === uklad.teraz || i === uklad.ms.length - 1 ? 900 : uklad.tempo;
      i = (i + 1) % uklad.ms.length;
      ta.budzik = setTimeout(tik, Math.max(30, postoj - (performance.now() - poczatek)));
    };
    tik();
  }
  function stop() {
    clearTimeout(gra?.budzik); gra = null;
    kontener.classList.remove('gra');
    graj.classList.remove('gra'); graj.setAttribute('aria-label', 'Odtwórz');
  }

  return {
    /**
     * nowy: {tryb, ms: [czas każdego słupka], teraz: numer słupka, tempo, sloty, skoki: [{nazwa, kiedy, i, od, do}], opis(i)}
     * slot: {wys, kolor, klasy} albo null. Zostajemy przy tej samej chwili, jeśli dalej jest na osi.
     */
    ustaw(nowy) {
      const inna = uklad?.tryb !== nowy.tryb || uklad.ms.length !== nowy.ms.length || uklad.ms[0] !== nowy.ms[0];
      uklad = nowy;
      if (inna) {
        kolumny = nowy.ms.map(() => el('div.slupek', {}, el('i')));
        slupki.replaceChildren(...kolumny);
        slupki.style.setProperty('--ile', nowy.ms.length);
        suwak.max = nowy.ms.length - 1;
        kontener.dataset.tryb = nowy.tryb;
        tryby.forEach((b) => b.setAttribute('aria-pressed', b.dataset.tryb === nowy.tryb));
        skoki.replaceChildren(...nowy.skoki.map((s) => el('button.skok', { type: 'button', style: `--waga:${s.do - s.od}`, onclick: () => { stop(); wybierz(s.i); } },
          el('span.skok-nazwa', {}, obieNazwy(s.nazwa, s.krotka)), s.kiedy && el('span.skok-czas', {}, s.kiedy))));
      }
      kolumny.forEach((k, i) => {
        const s = nowy.sloty[i];
        k.className = `slupek ${s?.klasy ?? 'pusty'}`;
        k.firstChild.style.height = s?.wys ? `${s.wys}%` : '';
        k.firstChild.style.backgroundColor = s?.kolor ?? '';
      });
      // „Było” i „będzie” stoją na torze tylko wtedy, gdy nie ma tam słupków do oglądania.
      const pelno = (a, b) => nowy.sloty.slice(a, b).some((s) => s?.klasy.startsWith('mokry'));
      tor.style.setProperty('--teraz', nowy.teraz / (nowy.ms.length - 1));
      tor.classList.toggle('bylo-pelne', pelno(0, nowy.teraz));
      tor.classList.toggle('bedzie-pelne', pelno(nowy.teraz + 1));
      if (!inna) opisz();
      return inna;
    },
    odswiezOpis: () => opisz(),
    wybrany: () => uklad?.ms[wybrany],
    numer: () => wybrany,
    wybierz,
    stop,
    graj: () => graj.click(),
  };
}
