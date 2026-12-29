// Animacja na opadzie: powoli opadające płatki tam, gdzie śnieg, i szybkie krople tam, gdzie deszcz.
// To własna warstwa WebGL, dzięki czemu leży pod nazwami miejscowości i trzyma się mapy przy przesuwaniu.
import { MercatorCoordinate } from 'maplibre-gl';
import { SZER, WYS, PROG, BRAK, dekoduj, mercDoPiksela, pikselDoMerc } from './radar/siatka.js';

const ODSTEP = 14; // px między znakami przy pełnym powiększeniu
const POL = 5; // liczb na jeden znak
const KLATKA = 55; // ms między klatkami: płynnie, a telefon się nie grzeje

const WIERZCHOLKI = `#version 300 es
uniform mat4 u_macierz; uniform vec2 u_ekran; uniform float u_czas; uniform float u_dpr;
in vec2 a_poz; in vec3 a_opis; // opis: śnieg?, moc 0–1, faza 0–1
out float v_kryje; out vec2 v_obrot; flat out float v_snieg;
void main() {
  float snieg = a_opis.x, moc = a_opis.y, faza = a_opis.z;
  float t = u_czas < 0. ? .5 : fract(u_czas / mix(.75, 3.6, snieg) * (.85 + .3 * faza) + faza);
  vec2 px = snieg > .5
    ? vec2(sin((t + faza) * 6.283) * 1.8, (t - .5) * 11.)
    : vec2(-(t - .5) * 5., (t - .5) * 15.);
  gl_Position = u_macierz * vec4(a_poz, 0., 1.);
  gl_Position.xy += px * vec2(2., -2.) / u_ekran * gl_Position.w;
  gl_PointSize = u_dpr * (snieg > .5 ? mix(13., 19., moc) : mix(11., 16., moc));
  float kat = snieg > .5 ? (faza - .5) * 1.6 + (t - .5) * .7 : 0.;
  v_obrot = vec2(cos(kat), sin(kat));
  v_kryje = u_czas < 0. ? 1. : smoothstep(0., .14, t) * (1. - smoothstep(.86, 1., t));
  v_snieg = snieg;
}`;
const PIKSELE = `#version 300 es
precision mediump float;
uniform sampler2D u_znaki;
in float v_kryje; in vec2 v_obrot; flat in float v_snieg;
out vec4 kolor;
void main() {
  vec2 p = gl_PointCoord - .5;
  p = vec2(p.x * v_obrot.x - p.y * v_obrot.y, p.x * v_obrot.y + p.y * v_obrot.x);
  if (max(abs(p.x), abs(p.y)) > .5) discard;
  kolor = texture(u_znaki, vec2((p.x + .5 + (1. - v_snieg)) * .5, p.y + .5)) * v_kryje;
}`;

/** Dwa znaki obok siebie: płatek i kropla. Biel na granatowej obwódce widać i na jasnym, i na ciemnym opadzie. */
function rysujZnaki(noc) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const x = c.getContext('2d');
  x.lineCap = 'round';
  const platek = new Path2D();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const p = (r, d = 0) => [32 + r * Math.cos(a) - d * Math.sin(a), 32 + r * Math.sin(a) + d * Math.cos(a)];
    platek.moveTo(32, 32); platek.lineTo(...p(27));
    platek.moveTo(...p(25, 6)); platek.lineTo(...p(18)); platek.lineTo(...p(25, -6));
  }
  const kropla = new Path2D('M101 12 91 52');
  for (const [grubosc, barwa] of [[8.5, 'rgba(20,60,120,.8)'], [5, '#fff']]) {
    x.lineWidth = grubosc; x.strokeStyle = barwa; x.stroke(platek);
  }
  for (const [grubosc, barwa] of noc ? [[11, 'rgba(12,40,84,.75)'], [6.5, '#fff']] : [[9, '#143c78']]) {
    x.lineWidth = grubosc; x.strokeStyle = barwa; x.stroke(kropla);
  }
  return c;
}

export function stworzPlatki(mapa) {
  const bezRuchu = matchMedia('(prefers-reduced-motion: reduce)');
  let nowyMotyw = false, noc = true, klatka = null, rodzaj = null, gl, program, vao, bufor, tekstura, miejsca = {}, ile = 0, zmiana = true, budzik = 0, stoi = false;

  /** Znaki stoją w siatce przypiętej do mapy, więc przy przesuwaniu jadą razem z nią. */
  function rozstaw() {
    zmiana = false;
    ile = 0;
    if (!klatka || !rodzaj) return new Float32Array();
    const b = mapa.getBounds();
    const lg = MercatorCoordinate.fromLngLat(b.getNorthWest()), pd = MercatorCoordinate.fromLngLat(b.getSouthEast());
    const krok = ODSTEP / (512 * 2 ** (Math.floor(mapa.getZoom() * 2) / 2));
    const [kL, wG] = pikselDoMerc(0, 0), [kP, wD] = pikselDoMerc(SZER - 1, WYS - 1);
    const i0 = Math.floor(Math.max(lg.x, kL) / krok), i1 = Math.ceil(Math.min(pd.x, kP) / krok);
    const j0 = Math.floor(Math.max(lg.y, wG) / krok), j1 = Math.ceil(Math.min(pd.y, wD) / krok);
    const dane = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      // Co drugi rząd przesunięty o pół kroku; małe opady łapiemy, szukając też obok środka.
      const x = (i + (j & 1) / 2) * krok, y = j * krok;
      let moc = 0, mx = x, my = y, k = 0, w = 0;
      for (const [dx, dy] of [[0, 0], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
        const [pk, pw] = mercDoPiksela(x + dx * krok, y + dy * krok).map(Math.round);
        if (pk < 0 || pw < 0 || pk >= SZER || pw >= WYS) continue;
        const v = klatka[pw * SZER + pk];
        if (v === BRAK || v < PROG || v <= moc) continue;
        moc = v; mx = x + dx * krok; my = y + dy * krok; k = pk; w = pw;
        if (!dx) break; // środek mokry: zostajemy w równej siatce
      }
      if (!moc) continue;
      const co = rodzaj(w * SZER + k);
      const snieg = co === 'śnieg' || (co !== 'deszcz' && (i + j) & 1) ? 1 : 0;
      const los = Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1;
      dane.push(mx, my, snieg, Math.min(1, Math.log2(1 + dekoduj(moc)) / 2.6), los);
    }
    ile = dane.length / POL;
    return new Float32Array(dane);
  }

  const odnow = () => { zmiana = true; };
  mapa.on('move', odnow);
  mapa.on('resize', odnow);

  function wgrajZnaki() {
    nowyMotyw = false;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tekstura);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, rysujZnaki(noc));
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  const warstwa = {
    id: 'platki', type: 'custom', renderingMode: '2d',
    onAdd(_, kontekst) {
      gl = kontekst;
      const cien = (rodzajCienia, kod) => {
        const s = gl.createShader(rodzajCienia);
        gl.shaderSource(s, kod); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('płatki', gl.getShaderInfoLog(s));
        return s;
      };
      program = gl.createProgram();
      gl.attachShader(program, cien(gl.VERTEX_SHADER, WIERZCHOLKI));
      gl.attachShader(program, cien(gl.FRAGMENT_SHADER, PIKSELE));
      gl.linkProgram(program);
      for (const u of ['u_macierz', 'u_ekran', 'u_czas', 'u_dpr', 'u_znaki']) miejsca[u] = gl.getUniformLocation(program, u);
      vao = gl.createVertexArray();
      bufor = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufor);
      for (const [nazwa, rozmiar, od] of [['a_poz', 2, 0], ['a_opis', 3, 8]]) {
        const a = gl.getAttribLocation(program, nazwa);
        gl.enableVertexAttribArray(a);
        gl.vertexAttribPointer(a, rozmiar, gl.FLOAT, false, POL * 4, od);
      }
      gl.bindVertexArray(null);
      tekstura = gl.createTexture();
      wgrajZnaki();
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    },
    render(_, { defaultProjectionData }) {
      if (zmiana) {
        const dane = rozstaw();
        gl.bindBuffer(gl.ARRAY_BUFFER, bufor);
        gl.bufferData(gl.ARRAY_BUFFER, dane, gl.DYNAMIC_DRAW);
      }
      if (!ile) return;
      if (nowyMotyw) wgrajZnaki();
      const plotno = mapa.getCanvas();
      gl.useProgram(program);
      gl.uniformMatrix4fv(miejsca.u_macierz, false, defaultProjectionData.mainMatrix);
      gl.uniform2f(miejsca.u_ekran, plotno.clientWidth, plotno.clientHeight);
      gl.uniform1f(miejsca.u_dpr, plotno.width / plotno.clientWidth);
      gl.uniform1f(miejsca.u_czas, bezRuchu.matches ? -1 : (performance.now() / 1000) % 3600);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tekstura);
      gl.uniform1i(miejsca.u_znaki, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.STENCIL_TEST);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.POINTS, 0, ile);
      gl.bindVertexArray(null);
      if (!budzik && !stoi && !bezRuchu.matches) budzik = setTimeout(() => { budzik = 0; mapa.triggerRepaint(); }, KLATKA);
    },
  };
  return {
    warstwa,
    /** Nowa klatka radaru i funkcja mówiąca, co gdzie pada (null, gdy nie wiadomo: wtedy bez znaków). */
    /** Pod zasłoniętą mapą nic nie musi padać. */
    wstrzymaj(tak) { stoi = tak; if (!tak) mapa.triggerRepaint(); },
    pokaz(nowaKlatka, nowyRodzaj) { klatka = nowaKlatka ?? null; rodzaj = nowyRodzaj; zmiana = true; mapa.triggerRepaint(); },
    motyw(m) { noc = m === 'noc'; nowyMotyw = true; },
    ile: () => ile,
  };
}
