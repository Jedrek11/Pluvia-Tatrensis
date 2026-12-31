// Znaki na opadzie: płatki tam, gdzie śnieg, i krople tam, gdzie deszcz. Stoją w miejscu, jak w Windy, żeby mapę czytało się spokojnie.
// To własna warstwa WebGL, dzięki czemu leży pod nazwami miejscowości i trzyma się mapy przy przesuwaniu.
import { MercatorCoordinate } from 'maplibre-gl';
import { KROPLA } from './ikony.js';
import { SZER, WYS, PROG, BRAK, dekoduj, mercDoPiksela, pikselDoMerc } from './radar/siatka.js';

const ODSTEP = 20; // px między znakami przy pełnym powiększeniu
const POL = 4; // liczb na jeden znak
const KROPLI = [1, 2.5]; // mm na godzinę: od tylu rysujemy dwie i trzy krople

const WIERZCHOLKI = `#version 300 es
uniform mat4 u_macierz; uniform float u_dpr;
in vec2 a_poz; in vec2 a_opis; // opis: numer znaku, moc 0–1
flat out float v_znak;
void main() {
  gl_Position = u_macierz * vec4(a_poz, 0., 1.);
  gl_PointSize = u_dpr * (a_opis.x < .5 ? mix(15., 21., a_opis.y) : 17. + 1.5 * a_opis.x);
  v_znak = a_opis.x;
}`;
const PIKSELE = `#version 300 es
precision mediump float;
uniform sampler2D u_znaki;
flat in float v_znak;
out vec4 kolor;
void main() { kolor = texture(u_znaki, vec2((v_znak + gl_PointCoord.x) / 4., gl_PointCoord.y)); }`;

/** Cztery znaki obok siebie: płatek oraz jedna, dwie i trzy krople. Biel na granatowej obwódce widać i na jasnym, i na ciemnym opadzie. */
function rysujZnaki(noc) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.lineCap = 'round';
  const platek = new Path2D();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    const p = (r, d = 0) => [32 + r * Math.cos(a) - d * Math.sin(a), 32 + r * Math.sin(a) + d * Math.cos(a)];
    platek.moveTo(32, 32); platek.lineTo(...p(27));
    platek.moveTo(...p(25, 6)); platek.lineTo(...p(18)); platek.lineTo(...p(25, -6));
  }
  for (const [grubosc, barwa] of [[8.5, 'rgba(20,60,120,.8)'], [5, '#fff']]) {
    x.lineWidth = grubosc; x.strokeStyle = barwa; x.stroke(platek);
  }
  // Kropla ma ten sam kształt co w ikonach pogody. Od góry biała, u dołu lekko błękitna, więc wygląda na pełną wody.
  const kropla = new Path2D(KROPLA);
  [[[0, 3, 12.5]], [[-12, -5, 9.5], [11, 9, 9.5]], [[-16, 10, 8], [1, -9, 8], [17, 11, 8]]].forEach((uklad, n) => {
    for (const [dx, dy, r] of uklad) {
      x.save();
      x.translate(96 + n * 64 + dx, 32 + dy); x.rotate(0.24); x.scale(r, r);
      x.lineJoin = 'round'; x.lineWidth = 7 / r; x.strokeStyle = noc ? 'rgba(12,40,84,.75)' : 'rgba(20,60,120,.85)'; x.stroke(kropla);
      const g = x.createLinearGradient(0, -1.4, 0, 1);
      g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#fff'); g.addColorStop(1, '#a9d5ff');
      x.fillStyle = g; x.fill(kropla);
      x.restore();
    }
  });
  return c;
}

export function stworzPlatki(mapa) {
  let nowyMotyw = false, noc = true, klatka = null, rodzaj = null, gl, program, vao, bufor, tekstura, miejsca = {}, ile = 0, zmiana = true;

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
      // Sam znak zawsze stoi w siatce, więc przy zmianie godziny nic nie skacze.
      const x = (i + (j & 1) / 2) * krok, y = j * krok;
      let moc = 0, k = 0, w = 0;
      for (const [dx, dy] of [[0, 0], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
        const [pk, pw] = mercDoPiksela(x + dx * krok, y + dy * krok).map(Math.round);
        if (pk < 0 || pw < 0 || pk >= SZER || pw >= WYS) continue;
        const v = klatka[pw * SZER + pk];
        if (v === BRAK || v < PROG || v <= moc) continue;
        moc = v; k = pk; w = pw;
        if (!dx) break; // środek mokry, więc nie trzeba szukać dalej
      }
      if (!moc) continue;
      const co = rodzaj(w * SZER + k);
      const snieg = co === 'śnieg' || (co !== 'deszcz' && (i + j) & 1), mm = dekoduj(moc);
      dane.push(x, y, snieg ? 0 : 1 + KROPLI.filter((prog) => mm >= prog).length, Math.min(1, Math.log2(1 + mm) / 2.6));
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
      for (const u of ['u_macierz', 'u_dpr', 'u_znaki']) miejsca[u] = gl.getUniformLocation(program, u);
      vao = gl.createVertexArray();
      bufor = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufor);
      for (const [nazwa, rozmiar, od] of [['a_poz', 2, 0], ['a_opis', 2, 8]]) {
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
      gl.uniform1f(miejsca.u_dpr, plotno.width / plotno.clientWidth);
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
    },
  };
  return {
    warstwa,
    /** Nowa klatka radaru i funkcja mówiąca, co gdzie pada (null, gdy nie wiadomo: wtedy bez znaków). */
    pokaz(nowaKlatka, nowyRodzaj) { klatka = nowaKlatka ?? null; rodzaj = nowyRodzaj; zmiana = true; mapa.triggerRepaint(); },
    motyw(m) { noc = m === 'noc'; nowyMotyw = true; },
    ile: () => ile,
  };
}
