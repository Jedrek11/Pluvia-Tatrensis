// Smugi wiatru: setki cząstek płyną z wiatrem i ciągną za sobą zanikający ogon.
// Własna warstwa WebGL, więc leżą pod nazwami miejscowości i jadą razem z mapą.
import { MercatorCoordinate } from 'maplibre-gl';
import { mercDoPiksela, pikselDoMerc, SZER, WYS } from './radar/siatka.js';
import { CO_ILE, SZER_S, WYS_S } from './model/pola.js';

const OGON = 16; // punktów w ogonie
const KROK = 33; // ms między krokami
const NA_KROK = 0.24; // px na krok przy 1 m/s: 10 m/s to ok. 70 px na sekundę

const WIERZCHOLKI = `#version 300 es
uniform mat4 u_macierz; uniform vec2 u_ekran; uniform float u_grubosc;
in vec2 a_rog; in vec4 a_odcinek; in vec2 a_kryje;
out float v_kryje; out float v_bok;
void main() {
  vec4 a = u_macierz * vec4(a_odcinek.xy, 0., 1.), b = u_macierz * vec4(a_odcinek.zw, 0., 1.);
  vec2 d = (b.xy / b.w - a.xy / a.w) * u_ekran;
  float dl = length(d);
  vec2 n = dl > .001 ? vec2(-d.y, d.x) / dl : vec2(0.);
  gl_Position = mix(a, b, a_rog.x);
  gl_Position.xy += n * a_rog.y * u_grubosc / u_ekran * gl_Position.w;
  v_kryje = mix(a_kryje.x, a_kryje.y, a_rog.x) * step(.05, dl);
  v_bok = a_rog.y;
}`;
const PIKSELE = `#version 300 es
precision mediump float;
uniform vec4 u_kolor; in float v_kryje; in float v_bok; out vec4 kolor;
void main() { float a = u_kolor.a * v_kryje * (1. - smoothstep(.45, 1., abs(v_bok))); kolor = vec4(u_kolor.rgb * a, a); }`;

export function stworzSmugi(mapa) {
  const bezRuchu = matchMedia('(prefers-reduced-motion: reduce)');
  let pole = null, noc = true, gl, program, vao, bufor, miejsca = {}, ile = 0, budzik = 0, stoi = false, ostatni = 0, powiekszenie = null;
  let x = [], y = [], wiek, zycie, dane = new Float32Array();

  function wiatr(mx, my) {
    const [k, w] = mercDoPiksela(mx, my);
    const c = Math.round(k / CO_ILE), r = Math.round(w / CO_ILE);
    return c < 0 || r < 0 || c >= SZER_S || r >= WYS_S ? -1 : r * SZER_S + c;
  }
  function widok() {
    const b = mapa.getBounds();
    const a = MercatorCoordinate.fromLngLat(b.getNorthWest()), z = MercatorCoordinate.fromLngLat(b.getSouthEast());
    const [kL, wG] = pikselDoMerc(0, 0), [kP, wD] = pikselDoMerc(SZER - 1, WYS - 1);
    return { l: Math.max(a.x, kL), g: Math.max(a.y, wG), p: Math.min(z.x, kP), d: Math.min(z.y, wD) };
  }
  function odrodz(i, o) {
    const mx = o.l + Math.random() * (o.p - o.l), my = o.g + Math.random() * (o.d - o.g);
    x[i].fill(mx); y[i].fill(my);
    wiek[i] = 0; zycie[i] = 40 + Math.random() * 90;
  }
  function rozsiej() {
    const p = mapa.getCanvas();
    ile = Math.round(Math.max(320, Math.min(1500, (p.clientWidth * p.clientHeight) / 620)));
    x = Array.from({ length: ile }, () => new Float64Array(OGON));
    y = Array.from({ length: ile }, () => new Float64Array(OGON));
    wiek = new Float32Array(ile); zycie = new Float32Array(ile);
    dane = new Float32Array(ile * (OGON - 1) * 6);
    const o = widok();
    for (let i = 0; i < ile; i++) { odrodz(i, o); wiek[i] = Math.random() * zycie[i]; }
    powiekszenie = mapa.getZoom();
    for (let n = 0; n < OGON; n++) krok();
  }
  function krok() {
    const naPx = 1 / (512 * 2 ** mapa.getZoom()), o = widok();
    for (let i = 0; i < ile; i++) {
      const xi = x[i], yi = y[i], n = wiatr(xi[0], yi[0]);
      if (n < 0 || ++wiek[i] > zycie[i] || xi[0] < o.l || xi[0] > o.p || yi[0] < o.g || yi[0] > o.d) { odrodz(i, o); continue; }
      xi.copyWithin(1, 0, OGON - 1); yi.copyWithin(1, 0, OGON - 1);
      xi[0] += pole.u[n] * NA_KROK * naPx;
      yi[0] -= pole.v[n] * NA_KROK * naPx;
    }
  }
  function zapisz() {
    let j = 0;
    for (let i = 0; i < ile; i++) {
      const moc = Math.min(1, wiek[i] / 10, (zycie[i] - wiek[i]) / 12);
      for (let k = 0; k < OGON - 1; k++) {
        dane[j++] = x[i][k]; dane[j++] = y[i][k]; dane[j++] = x[i][k + 1]; dane[j++] = y[i][k + 1];
        dane[j++] = moc * (1 - k / (OGON - 1)); dane[j++] = moc * (1 - (k + 1) / (OGON - 1));
      }
    }
  }

  const warstwa = {
    id: 'smugi', type: 'custom', renderingMode: '2d',
    onAdd(_, kontekst) {
      gl = kontekst;
      const cien = (rodzaj, kod) => {
        const s = gl.createShader(rodzaj);
        gl.shaderSource(s, kod); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('smugi', gl.getShaderInfoLog(s));
        return s;
      };
      program = gl.createProgram();
      gl.attachShader(program, cien(gl.VERTEX_SHADER, WIERZCHOLKI));
      gl.attachShader(program, cien(gl.FRAGMENT_SHADER, PIKSELE));
      gl.linkProgram(program);
      for (const u of ['u_macierz', 'u_ekran', 'u_grubosc', 'u_kolor']) miejsca[u] = gl.getUniformLocation(program, u);
      vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const rogi = gl.createBuffer(), rog = gl.getAttribLocation(program, 'a_rog');
      gl.bindBuffer(gl.ARRAY_BUFFER, rogi);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 0, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(rog);
      gl.vertexAttribPointer(rog, 2, gl.FLOAT, false, 0, 0);
      bufor = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, bufor);
      for (const [nazwa, rozmiar, od] of [['a_odcinek', 4, 0], ['a_kryje', 2, 16]]) {
        const a = gl.getAttribLocation(program, nazwa);
        gl.enableVertexAttribArray(a);
        gl.vertexAttribPointer(a, rozmiar, gl.FLOAT, false, 24, od);
        gl.vertexAttribDivisor(a, 1);
      }
      gl.bindVertexArray(null);
    },
    render(_, { defaultProjectionData }) {
      if (!pole) return;
      if (powiekszenie == null || Math.abs(mapa.getZoom() - powiekszenie) > 0.4) rozsiej();
      const teraz = performance.now();
      if (!bezRuchu.matches && teraz - ostatni >= KROK - 4) { krok(); ostatni = teraz; }
      zapisz();
      const p = mapa.getCanvas();
      gl.useProgram(program);
      gl.uniformMatrix4fv(miejsca.u_macierz, false, defaultProjectionData.mainMatrix);
      gl.uniform2f(miejsca.u_ekran, p.clientWidth, p.clientHeight);
      gl.uniform1f(miejsca.u_grubosc, 1.9);
      gl.uniform4fv(miejsca.u_kolor, noc ? [0.94, 1, 0.98, 0.85] : [0.05, 0.2, 0.2, 0.7]);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.STENCIL_TEST);
      gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufor);
      gl.bufferData(gl.ARRAY_BUFFER, dane, gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ile * (OGON - 1));
      gl.bindVertexArray(null);
      if (!budzik && !stoi && !bezRuchu.matches) budzik = setTimeout(() => { budzik = 0; mapa.triggerRepaint(); }, KROK);
    },
  };
  mapa.on('resize', () => { powiekszenie = null; });
  return {
    warstwa,
    /** Pole wiatru {u, v} albo null, żeby schować smugi. */
    wstrzymaj(tak) { stoi = tak; if (!tak) mapa.triggerRepaint(); },
    pokaz(nowe) { if (!pole && nowe) powiekszenie = null; pole = nowe; mapa.triggerRepaint(); },
    motyw(m) { noc = m === 'noc'; },
    ile: () => (pole ? ile : 0),
  };
}
