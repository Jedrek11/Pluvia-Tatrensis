// Żywe niebo nad granią Tatr. Pokazuje pogodę o wybranej godzinie: słońce i księżyc stoją tam, gdzie naprawdę,
// chmur jest tyle, ile w prognozie, a gdy ma padać, to pada. Grań jest policzona z modelu terenu (gran.js).
import { PASMA, AZYMUT_OD, AZYMUT_DO, GIEWONT } from './gran.js';
import { gdzieSlonce, gdzieKsiezyc } from './slonce.js';

const spokojnie = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false }; // testy chodzą bez przeglądarki
const zakres = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const gladko = (v, a, b) => { const x = zakres((v - a) / (b - a)); return x * x * (3 - 2 * x); };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mieszaj = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (k, a = 1) => `rgba(${k.map(Math.round).join()},${a})`;

/** Barwy czystego nieba [góra, środek, przy grani] zależnie od wysokości słońca. */
const NIEBO = [
  [-18, '#0a1626', '#10253a', '#1a3a4d'], [-9, '#12203f', '#233a5c', '#41607a'], [-4, '#1d2f57', '#574f78', '#c0705f'],
  [0, '#24487a', '#7f7391', '#f2a064'], [5, '#255f98', '#5f93bb', '#f3c993'], [14, '#1c62a3', '#458cc4', '#a5cfe4'], [45, '#175aa0', '#3a86c6', '#8fc6e6'],
].map(([w, ...k]) => [w, ...k.map(hex)]);
const SZARO = { dzien: ['#4a6072', '#6d8595', '#94a7b1'].map(hex), noc: ['#13212b', '#20313d', '#31454f'].map(hex) };
const MOKRO = { dzien: ['#35506a', '#4f6c84', '#738d9e'].map(hex), noc: ['#0f1c29', '#182b3b', '#25404f'].map(hex) };
function barwyNieba(wys) {
  let i = 1;
  while (i < NIEBO.length - 1 && NIEBO[i][0] < wys) i++;
  const a = NIEBO[i - 1], b = NIEBO[i], t = zakres((wys - a[0]) / (b[0] - a[0]));
  return [1, 2, 3].map((n) => mieszaj(a[n], b[n], t));
}

// Ten sam rozkład gwiazd i chmur za każdym razem: niebo ma być znajome, a nie losowe.
const los = ((x) => () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646)(20261229);
const GWIAZDY = Array.from({ length: 90 }, () => ({ x: los(), y: los() ** 1.4, r: 0.45 + los() ** 3 * 0.95, f: los() * 6.3, t: 0.6 + los() * 1.6 }));
const CHMURY = Array.from({ length: 9 }, (_, i) => ({ x: (i * 0.618 + 0.1) % 1, y: 0.08 + los() * 0.5, s: 0.65 + los() * 0.75, v: 0.6 + los() * 0.8, k: Array.from({ length: 8 }, (_, n) => { const r = 7 + 13 * Math.cos((n - 3.5) / 2.7) * (0.6 + los() * 0.6); return { x: (n - 3.5) * 13 + los() * 7, y: -r * (0.5 + los() * 0.3), r }; }) })); // kłęby stoją na wspólnej podstawie, więc chmura ma płaski spód
// Światła Zakopanego: gęściej w środku doliny, rzadziej na zboczach.
const SWIATLA = Array.from({ length: 64 }, () => { const a = (los() + los() + los()) / 3; return { x: 0.06 + a * 0.98, y: los() ** 1.8, r: 0.5 + los() * 0.55, f: los() * 6.3, b: los() }; });
const CZASTKI = Array.from({ length: 130 }, () => ({ x: los(), y: los(), z: 0.45 + los() * 0.55, f: los() * 6.3 }));

export function stworzNiebo(plotno, { stopien = 66 } = {}) {
  const ctx = plotno.getContext('2d');
  let W = 0, H = 0, cel = null, jest = null, klatka = 0, bylo = 0, widac = true, wiatrX = 0, podloze = [15, 24, 23], blysk = 0, nastepny = 0;
  let sciezki = [];

  function zmierz() {
    const r = plotno.getBoundingClientRect(), g = Math.min(3, devicePixelRatio || 1);
    if (!r.width || !r.height) return;
    W = plotno.clientWidth; H = plotno.clientHeight;
    plotno.width = Math.round(W * g); plotno.height = Math.round(H * g);
    ctx.setTransform(g, 0, 0, g, 0, 0);
    // Giewont stoi w dwóch trzecich szerokości, bo po lewej jest napis. Pion lekko podbity, jak robi to oko.
    const naStopien = Math.max(W / stopien, 5.4), srodek = W * 0.7;
    const px = (az) => srodek + (az - GIEWONT) * naStopien, py = (kat) => H - 7 - kat * Math.min(naStopien * 1.12, (H * 0.6) / 6.9);
    sciezki = PASMA.map((pasmo, n) => {
      const s = new Path2D();
      s.moveTo(-5, H + 2);
      pasmo.forEach((v, i) => {
        const az = AZYMUT_OD + ((AZYMUT_DO - AZYMUT_OD) * i) / (pasmo.length - 1), x = px(az);
        if (i === 0) s.lineTo(-5, py(v / 100));
        s.lineTo(x, n === 3 ? H - 1 - (v / 100 + 3) * 4.2 : py(v / 100));
      });
      s.lineTo(Math.max(W + 5, px(AZYMUT_DO)), n === 3 ? H - 4 : py(pasmo.at(-1) / 100)); s.lineTo(Math.max(W + 5, px(AZYMUT_DO)), H + 2);
      s.closePath();
      return s;
    });
    sciezki.krzyz = [px(GIEWONT + 0.1), py(6.88)];
    sciezki.gora = py(6.9);
    podloze = hex(getComputedStyle(plotno).getPropertyValue('--podnoze').trim() || '#14201e');
    rysuj(performance.now());
  }

  const zBiegiem = (a, b, dt, ile) => a + (b - a) * (1 - Math.exp(-dt / ile));
  function dogon(dt) {
    let rusza = false;
    for (const k of ['ms', 'chmury', 'mm', 'snieg', 'mgla', 'wiatr']) {
      const n = zBiegiem(jest[k], cel[k], dt, k === 'ms' ? 170 : 260);
      if (Math.abs(n - cel[k]) > (k === 'ms' ? 20_000 : 0.004)) { jest[k] = n; rusza = true; } else jest[k] = cel[k];
    }
    return rusza;
  }

  function rysuj(t) {
    if (!jest || !W) return;
    const { ms, lat, lon, mm, snieg, mgla } = jest, chmury = jest.chmury / 100;
    const s = gdzieSlonce(ms, lat, lon), k = gdzieKsiezyc(ms, lat, lon);
    const dzien = gladko(s.wys, -7, 5), pelne = gladko(chmury, 0.35, 1), mokro = zakres(mm * 3);
    const szaro = SZARO.noc.map((n, i) => mieszaj(n, SZARO.dzien[i], dzien)), mokre = MOKRO.noc.map((n, i) => mieszaj(n, MOKRO.dzien[i], dzien));
    const niebo = barwyNieba(s.wys).map((b, i) => mieszaj(mieszaj(b, szaro[i], pelne * 0.86), mokre[i], mokro * 0.9));
    const dolem = sciezki.gora + 16;

    let g = ctx.createLinearGradient(0, 0, 0, H * 0.95);
    g.addColorStop(0, rgb(niebo[0])); g.addColorStop(0.5, rgb(niebo[1])); g.addColorStop(1, rgb(niebo[2]));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    const gwiazdy = gladko(-s.wys, 5, 13) * (1 - gladko(chmury, 0.25, 0.95)) * (1 - mokro);
    if (gwiazdy > 0.01) for (const z of GWIAZDY) {
      ctx.globalAlpha = gwiazdy * (0.62 + 0.38 * Math.sin((t / 1000) * z.t + z.f)) * (1 - z.y * 0.5);
      ctx.fillStyle = '#eaf3ff'; ctx.beginPath(); ctx.arc(z.x * W, z.y * dolem, z.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Kierunek jest ściśnięty, żeby słońce przeszło przez pasek od wschodu do zachodu, ale w południe stoi nad Giewontem jak w rzeczywistości.
    const nieboX = (az) => W * 0.7 + ((az - GIEWONT) / 168) * W, nieboY = (w) => (w < 5 ? H - 7 - w * 7 : Math.max(17, sciezki.gora + 6 - (1 - Math.exp(-(w - 5) / 13)) * (sciezki.gora - 6)));
    if (k.wys > -3 && s.wys < 4) ksiezyc(nieboX(k.azymut), nieboY(k.wys), k, gladko(k.wys, -3, 4) * (1 - gladko(chmury, 0.45, 1) * 0.9) * (1 - mokro) * (1 - gladko(s.wys, -6, 4) * 0.7));

    const blask = barwyNieba(s.wys)[2], jasna = mieszaj(mieszaj([44, 60, 72], [238, 243, 246], dzien), blask, gladko(s.wys, -7, -1) * (1 - gladko(s.wys, 2, 9)) * 0.42);
    const barwaChmury = mieszaj(jasna, mieszaj([28, 42, 54], [128, 148, 163], dzien), zakres(mokro * 0.85 + pelne * 0.25));
    // Słońce świeci zza chmur, a nie przed nimi.
    if (s.wys > -9) slonce(nieboX(s.azymut), nieboY(s.wys), s.wys, (1 - gladko(chmury, 0.55, 1)) * (1 - mokro));
    const cienChmury = mieszaj(barwaChmury, niebo[1], 0.34 + 0.2 * dzien);
    CHMURY.forEach((c, i) => chmura(c, i, zakres(chmury * 1.25 * CHMURY.length - i) * (0.4 + 0.42 * dzien), barwaChmury, cienChmury, 1 - pelne, t));

    // Im dalej, tym bardziej góry giną w powietrzu. Zimą i wiosną wierzchołki są białe.
    const m = new Date(ms).getUTCMonth(), zima = m >= 10 || m <= 4 ? 1 : 0;
    const cien = mieszaj([9, 17, 24], zima ? [44, 74, 92] : [32, 70, 66], dzien), szczyt = mieszaj([112, 142, 160], [232, 241, 247], dzien);
    const swit = gladko(s.wys, -5, -0.5) * (1 - gladko(s.wys, 3, 9)) * (1 - pelne) * (1 - mokro);
    [0.62, 0.42, 0.16].forEach((powietrze, n) => {
      const mglisto = zakres(powietrze + mgla * (0.5 - n * 0.12) + mokro * 0.14), dol = mieszaj(mieszaj(cien, [66, 58, 98], swit * 0.75), niebo[2], mglisto * (1 - swit * 0.45));
      let gora = zima ? mieszaj(mieszaj(cien, szczyt, 0.62 + 0.26 * dzien - n * 0.08), niebo[2], mglisto * (0.75 - 0.25 * dzien)) : mieszaj(dol, niebo[1], 0.12);
      gora = mieszaj(gora, [255, 158, 118], swit * (0.62 - n * 0.1));
      const gr = ctx.createLinearGradient(0, sciezki.gora, 0, H - 4);
      gr.addColorStop(0, rgb(gora)); gr.addColorStop(0.42, rgb(mieszaj(gora, dol, 0.7 - 0.22 * dzien * zima))); gr.addColorStop(1, rgb(dol));
      ctx.fillStyle = gr; ctx.fill(sciezki[n]);
      if (n === 2) { const [x, y] = sciezki.krzyz; ctx.fillStyle = rgb(mieszaj(dol, [0, 0, 0], 0.35)); ctx.fillRect(x - 0.4, y - 4.2, 0.9, 5); ctx.fillRect(x - 1.6, y - 3.2, 3.3, 0.8); }
    });
    const swiatla = gladko(-s.wys, 1, 7) * (1 - mgla * 0.7);
    if (swiatla > 0.01) for (const z of SWIATLA) {
      const y = H - 13 - z.y * H * 0.13;
      ctx.globalAlpha = swiatla * (0.55 + 0.35 * z.b + 0.1 * Math.sin(t / 700 + z.f));
      ctx.fillStyle = z.b > 0.82 ? '#dff0ff' : z.b > 0.4 ? '#ffd48a' : '#ffb765';
      ctx.beginPath(); ctx.arc(z.x * W, y, z.r, 0, 7); ctx.fill();
      ctx.globalAlpha *= 0.16; ctx.beginPath(); ctx.arc(z.x * W, y, z.r * 4, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (mgla > 0.02) {
      const gm = ctx.createLinearGradient(0, sciezki.gora - 6, 0, H);
      gm.addColorStop(0, rgb(niebo[2], 0)); gm.addColorStop(0.55, rgb(mieszaj(niebo[2], jasna, 0.4), 0.72 * mgla)); gm.addColorStop(1, rgb(mieszaj(niebo[2], jasna, 0.5), 0.9 * mgla));
      ctx.fillStyle = gm; ctx.fillRect(0, 0, W, H);
    }

    // Lewa strona trochę ciemniejsza, żeby biały napis był czytelny także w słoneczne południe.
    const doKad = W * (W < 700 ? 0.8 : 0.72), cienNapisu = 0.3 + dzien * (0.18 + 0.12 * zakres(Math.max(chmury, mgla) * 2));
    const gl = ctx.createLinearGradient(0, 0, doKad, 0);
    gl.addColorStop(0, `rgba(6,18,28,${cienNapisu})`); gl.addColorStop(Math.min(0.62, 210 / doKad), `rgba(6,18,28,${cienNapisu * 0.8})`); gl.addColorStop(1, 'rgba(6,18,28,0)');
    ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);

    if (mm > 0.03) opad(t, mm, snieg);
    if (blysk > 0.01) { ctx.fillStyle = `rgba(226,236,255,${blysk * 0.4})`; ctx.fillRect(0, 0, W, H); }
    // Najbliższy pagórek ma barwę panelu, więc krajobraz płynnie przechodzi w resztę strony.
    ctx.fillStyle = rgb(podloze); ctx.fill(sciezki[3]);
  }

  function slonce(x, y, wys, moc) {
    const nisko = 1 - gladko(wys, 1, 14), zar = mieszaj([255, 233, 176], [255, 150, 92], nisko), r = 60 + 70 * nisko;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgb(zar, 0.75 * moc)); g.addColorStop(0.25, rgb(zar, 0.32 * moc)); g.addColorStop(1, rgb(zar, 0));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = rgb(mieszaj([255, 250, 232], [255, 205, 150], nisko), zakres(moc * 1.1 - 0.08)); ctx.beginPath(); ctx.arc(x, y, 9.5, 0, 7); ctx.fill();
  }
  function ksiezyc(x, y, { faza, oswietlenie }, moc) {
    if (moc < 0.02) return;
    const r = 8.5, g = ctx.createRadialGradient(x, y, r * 0.6, x, y, 46);
    g.addColorStop(0, `rgba(214,228,240,${0.42 * moc * oswietlenie})`); g.addColorStop(1, 'rgba(214,228,240,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalAlpha = moc; ctx.translate(x, y); ctx.rotate(0.35);
    ctx.fillStyle = 'rgba(150,172,190,.2)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
    // Jasna część to półkole plus albo minus elipsa. Do pełni świeci prawa strona, potem lewa.
    const rosnie = faza < 0.5, p = Math.cos(faza * 2 * Math.PI) ;
    ctx.fillStyle = '#f4efdc'; ctx.beginPath(); ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, !rosnie);
    ctx.ellipse(0, 0, Math.abs(p) * r, r, 0, Math.PI / 2, -Math.PI / 2, rosnie ? p > 0 : p < 0); ctx.fill();
    ctx.restore();
  }
  /**
   * Dwie warstwy: cień od spodu i jasny wierzch. ostra: pojedynczy obłok ma wyraźny brzeg, pełne zachmurzenie jest miękkie.
   * Gotowy obłok czeka na osobnym płótnie i rysujemy go od nowa dopiero, gdy zmieni się światło.
   */
  const obloki = CHMURY.map(() => ({ plotno: document.createElement('canvas'), klucz: '' }));
  function chmura(c, nr, moc, barwa, cien, ostra, t) {
    if (moc < 0.01) return;
    const o = obloki[nr], skala = Math.min(4, (plotno.width / W) * c.s * 1.45), klucz = [...barwa, ...cien].map((v) => Math.round(v / 3)).join() + ostra.toFixed(1) + skala.toFixed(2);
    if (o.klucz !== klucz) {
      o.klucz = klucz;
      o.plotno.width = 176 * skala; o.plotno.height = 80 * skala;
      const p = o.plotno.getContext('2d');
      p.setTransform(skala, 0, 0, skala, 88 * skala, 52 * skala);
      for (const [kolor, dy, ile, sila] of [[cien, 2.5, 1.42, 0.8], [barwa, -2.5, 1.22, 1]]) for (const { x: a, y: b, r } of c.k) {
        const R = r * ile, g = p.createRadialGradient(a, b + dy, 0, a, b + dy, R);
        g.addColorStop(0, rgb(kolor, sila)); g.addColorStop(0.42 + 0.2 * ostra, rgb(kolor, sila * (0.62 + 0.22 * ostra))); g.addColorStop(1, rgb(kolor, 0));
        p.fillStyle = g; p.beginPath(); p.arc(a, b + dy, R, 0, 7); p.fill();
      }
    }
    const szer = W + 190, x = ((((c.x * szer + wiatrX * c.v) % szer) + szer) % szer) - 95, y = c.y * dolChmur() + 8 + Math.sin(t / 5200 + c.x * 9) * 1.2;
    const sx = c.s * (1.45 - 0.3 * ostra), sy = c.s * (0.72 + 0.16 * ostra);
    ctx.globalAlpha = Math.min(1, moc * 1.15);
    ctx.drawImage(o.plotno, x - 88 * sx, y - 52 * sy, 176 * sx, 80 * sy);
    ctx.globalAlpha = 1;
  }
  const dolChmur = () => sciezki.gora + 14;
  function opad(t, mm, snieg) {
    const ile = Math.round(zakres(0.22 + Math.log2(1 + mm) * 0.3) * CZASTKI.length * zakres(W / 420, 0.75, 1)), znos = zakres(jest.wiatr / 70, 0.08, 0.8);
    for (let i = 0; i < ile; i++) {
      const c = CZASTKI[i], platek = i / ile < snieg;
      if (platek) {
        const v = 0.018 + 0.02 * c.z, y = ((c.y + (t / 1000) * v * 9) % 1.1) * H - 4, x = ((((c.x + (t / 1000) * znos * 0.07 * c.z) % 1) + 1) % 1) * (W + 20) - 10 + Math.sin(t / 900 + c.f) * 5;
        ctx.fillStyle = `rgba(255,255,255,${0.45 + 0.5 * c.z * c.z})`; ctx.beginPath(); ctx.arc(x, y, 0.7 + 1.5 * c.z * c.z, 0, 7); ctx.fill();
      } else {
        const v = 1.5 + 0.9 * c.z, l = 7 + 7 * c.z, y = ((c.y + (t / 1000) * v) % 1.2) * H - 8, x = ((((c.x + (t / 1000) * znos * 0.6) % 1) + 1) % 1) * (W + 40) - 20;
        ctx.strokeStyle = `rgba(205,228,255,${0.22 + 0.4 * c.z * c.z})`; ctx.lineWidth = 0.7 + 0.6 * c.z; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + l * znos * 0.6, y + l); ctx.stroke();
      }
    }
  }

  function petla(t) {
    klatka = 0;
    const dt = Math.min(80, t - bylo);
    const rusza = dogon(dt), pada = jest.mm > 0.03;
    // Same chmury i gwiazdy nie potrzebują 60 klatek na sekundę.
    if (!rusza && !blysk && t - bylo < (pada ? 24 : 42)) { klatka = requestAnimationFrame(petla); return; }
    bylo = t;
    wiatrX += (dt / 1000) * (1.5 + jest.wiatr * 0.14);
    if (cel.burza && t > nastepny) { if (nastepny) blysk = 1; nastepny = t + 5000 + Math.random() * 6000; }
    blysk = blysk < 0.02 ? 0 : blysk * Math.exp(-dt / 130);
    rysuj(t);
    zaplanuj();
  }
  function zaplanuj() { if (!klatka && jest && widac && !document.hidden && !spokojnie.matches) klatka = requestAnimationFrame(petla); }

  new ResizeObserver(zmierz).observe(plotno);
  new IntersectionObserver(([e]) => { widac = e.isIntersecting; bylo = performance.now(); zaplanuj(); }).observe(plotno);
  document.addEventListener('visibilitychange', () => { bylo = performance.now(); zaplanuj(); });

  return {
    /** {ms, lat, lon, chmury 0–100, mm na godzinę, snieg 0–1 (jaka część opadu), mgla 0–1, wiatr km/h, burza} */
    pokaz(nowe) {
      cel = { chmury: 60, mm: 0, snieg: 0, mgla: 0, wiatr: 10, burza: false, ...nowe };
      const skok = !jest || spokojnie.matches || Math.abs(jest.ms - cel.ms) > 5 * 86_400_000;
      jest = skok ? { ...cel } : { ...jest, lat: cel.lat, lon: cel.lon };
      if (!W) zmierz();
      if (skok) rysuj(performance.now());
      zaplanuj();
    },
    przemaluj: zmierz,
  };
}
