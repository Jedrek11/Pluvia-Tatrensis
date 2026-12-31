import { Map as Mapa, Marker, NavigationControl, GeolocateControl, AttributionControl, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import adresWatku from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { NAROZNIKI, SZER, WYS, BRAK, PROG, doPiksela, wSiatce } from './radar/siatka.js';
import { TABLICE, modelRGBA } from './radar/kolory.js';
import { el } from './pomoc.js';
import { telefon } from './telefon.js';
import { stworzPlatki } from './platki.js';
import { stworzSmugi } from './smugi.js';

setWorkerUrl(adresWatku);

// Barwy mapy: [noc, dzień]. Reszta stylu jest wspólna.
const BARWY = {
  tlo: { 'background-color': ['#0f1c22', '#e7edee'] },
  // Im wyżej, tym jaśniej: doliny toną w granacie, a Tatry świecą jak ośnieżone.
  wysokosci: { 'color-relief-color': [[100, '#0e1a20', 500, '#11222a', 800, '#152a31', 1200, '#1c363d', 1550, '#2b4a53', 1900, '#4b6e7a', 2250, '#7f9fab', 2600, '#b4ccd5'],
    [100, '#e3ebe7', 500, '#dfe9e2', 800, '#d8e5db', 1200, '#d3e1d9', 1550, '#dbe6e6', 1900, '#e9f0f3', 2250, '#f6fafb', 2600, '#ffffff']].map((b) => ['interpolate', ['linear'], ['elevation'], ...b]) },
  las: { 'fill-color': ['#12302b', '#bfd3c4'] },
  zabudowa: { 'fill-color': ['#2c3c42', '#dcdfdb'] },
  rzezba: {
    'hillshade-shadow-color': ['#03090d', '#365361'], 'hillshade-highlight-color': ['#7fa3ad', '#ffffff'], 'hillshade-accent-color': ['#081218', '#5a7480'],
  },
  woda: { 'fill-color': ['#0a1f2e', '#b5d2de'] },
  rzeki: { 'line-color': ['#1d3d4d', '#a5c8d6'] },
  drogi: { 'line-color': ['#40555c', '#ffffff'] },
  ulice: { 'line-color': ['#33464d', '#ffffff'] },
  szlaki: { 'line-color': ['#6d8279', '#8b9b92'] },
  wojewodztwa: { 'line-color': ['#8fa59d', '#7d8f87'] },
  'granice-blask': { 'line-color': ['#ffd9a8', '#ffffff'] },
  granice: { 'line-color': ['#f2dcc0', '#7a4a3a'] },
  szczyty: { 'text-color': ['#d8ccb8', '#4a4036'] },
  wsie: { 'text-color': ['#a9bbb4', '#40544c'] },
  miasteczka: { 'text-color': ['#d5e0db', '#1d2f29'] },
  miasta: { 'text-color': ['#f1f6f4', '#1d2f29'] },
  wartosci: { 'text-color': ['#ffffff', '#14241f'] },
  'wartosci-szczyty': { 'text-color': ['#ffffff', '#14241f'] },
};
const OBWODKA = ['rgba(8,17,22,.85)', 'rgba(246,250,251,.92)'];
for (const w of ['szczyty', 'wsie', 'miasteczka', 'miasta', 'wartosci', 'wartosci-szczyty']) BARWY[w]['text-halo-color'] = OBWODKA;
const farba = (id, motyw) => Object.fromEntries(Object.entries(BARWY[id] ?? {}).map(([k, [noc, dzien]]) => [k, motyw === 'noc' ? noc : dzien]));

const NAZWA = ['coalesce', ['get', 'name:pl'], ['get', 'name']];
const omt = (id, type, warstwa, reszta) => ({ id, type, source: 'omt', 'source-layer': warstwa, ...reszta });
const miejsce = (id, klasa, minzoom, rozmiar, font) =>
  omt(id, 'symbol', 'place', {
    minzoom, filter: ['==', ['get', 'class'], klasa],
    layout: {
      'text-field': NAZWA, 'text-font': [font], 'text-size': rozmiar, 'text-padding': 11,
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 99], 'text-max-width': 8,
      'text-anchor': 'top', 'text-offset': [0, 0.55], // nazwa pod miejscem, żeby cel jej nie zasłaniał
    },
    paint: { 'text-halo-width': 1.4 },
  });
const wartosci = (id, odstepy) => ({
  id, type: 'symbol', source: 'wartosci', filter: ['==', ['get', 'szczyt'], id === 'wartosci-szczyty'],
  layout: {
    'text-field': ['get', 't'], 'text-font': ['Noto Sans Bold'], 'text-size': 12.5, 'text-allow-overlap': true, 'text-ignore-placement': true,
    'text-offset': ['match', ['get', 'linie'], 2, ['literal', odstepy[1]], 3, ['literal', [0, 3]], ['literal', odstepy[0]]],
  },
  paint: { 'text-halo-width': 1.5 },
});

const styl = (motyw) => ({
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    teren: {
      type: 'raster-dem', tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'], encoding: 'terrarium',
      tileSize: 512, maxzoom: 12, attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>',
    },
    wartosci: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    stacje: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
  },
  layers: [
    { id: 'tlo', type: 'background' },
    { id: 'wysokosci', type: 'color-relief', source: 'teren' },
    omt('las', 'fill', 'landcover', { filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-opacity': 0.4 } }),
    omt('zabudowa', 'fill', 'landuse', { filter: ['==', ['get', 'class'], 'residential'] }),
    {
      id: 'rzezba', type: 'hillshade', source: 'teren',
      paint: { 'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 5, 0.25, 9, 0.42] },
    },
    omt('woda', 'fill', 'water'),
    omt('rzeki', 'line', 'waterway', { minzoom: 8, paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 13, 1.6] } }),
    omt('drogi', 'line', 'transportation', {
      minzoom: 7, filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], true, false],
      paint: { 'line-opacity': 0.85, 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.6, 10, 1.4, 14, 5] },
    }),
    omt('ulice', 'line', 'transportation', {
      minzoom: 12, filter: ['match', ['get', 'class'], ['tertiary', 'minor'], true, false],
      paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 15, 4] },
    }),
    omt('szlaki', 'line', 'transportation', {
      minzoom: 12, filter: ['==', ['get', 'class'], 'path'], paint: { 'line-width': 0.8, 'line-dasharray': [3, 2] },
    }),
    omt('wojewodztwa', 'line', 'boundary', { filter: ['==', ['get', 'admin_level'], 4], paint: { 'line-width': 0.6, 'line-opacity': 0.5 } }),
    omt('granice-blask', 'line', 'boundary', {
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 3, 10, 7], 'line-blur': ['interpolate', ['linear'], ['zoom'], 5, 2, 10, 6], 'line-opacity': 0.3 },
    }),
    omt('granice', 'line', 'boundary', {
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.8, 10, 1.4], 'line-opacity': 0.9 },
    }),
    {
      id: 'stacje', type: 'circle', source: 'stacje',
      paint: {
        'circle-color': ['get', 'kolor'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 9, 2],
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 2.2, 9, 6],
      },
    },
    omt('szczyty', 'symbol', 'mountain_peak', {
      // Z daleka tylko najwyższe, z bliska wszystkie.
      minzoom: 8.4, filter: ['>=', ['coalesce', ['get', 'ele'], 0], ['step', ['zoom'], 2450, 9.5, 1950, 10.5, 0]],
      layout: {
        'text-field': ['concat', '▲\n', NAZWA, ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['get', 'ele']], ' m'], '']],
        'text-font': ['Noto Sans Regular'], 'text-size': 10.5, 'text-padding': 12, 'text-anchor': 'top', 'text-offset': [0, -0.55], 'symbol-sort-key': ['-', 0, ['coalesce', ['get', 'ele'], 0]],
      },
      paint: { 'text-halo-width': 1.4 },
    }),
    miejsce('wsie', 'village', 9.5, 11.5, 'Noto Sans Regular'),
    miejsce('miasteczka', 'town', 7, ['interpolate', ['linear'], ['zoom'], 7, 11, 12, 15], 'Noto Sans Regular'),
    miejsce('miasta', 'city', 4, ['interpolate', ['linear'], ['zoom'], 5, 12, 10, 18], 'Noto Sans Bold'),
    wartosci('wartosci', [[0, 2.15], [0, 3.35]]),
    wartosci('wartosci-szczyty', [[0, 3.15], [0, 4.15]]),
  ].map((w) => ({ ...w, paint: { ...w.paint, ...farba(w.id, motyw) } })),
});
/** Dane kończą się prostokątem, więc przy brzegu rozpływają się, zamiast urywać jak nożem. */
const BRZEG = 46;
function rozmyjBrzeg(piksele) {
  const scisz = (i, f) => { const p = piksele[i]; piksele[i] = (((p >>> 24) * f) << 24 | (p & 0xffffff)) >>> 0; };
  for (let w = 0; w < WYS; w++) {
    const pion = Math.min(w, WYS - 1 - w);
    for (let k = 0; k < SZER; k++) {
      const d = Math.min(pion, k, SZER - 1 - k);
      if (d >= BRZEG) { k = SZER - 1 - BRZEG; continue; } // środek wiersza pomijamy
      const x = d / BRZEG;
      scisz(w * SZER + k, x * x * (3 - 2 * x));
    }
  }
}
const PRZENIKANIE = 220; // ms, krócej niż postój na godzinie przy odtwarzaniu
const PODPISY = ['miasta', 'miasteczka', 'wsie', 'szczyty'];

const TATRY = { center: [20.0, 49.3], zoom: 8.7 };
const KRAJE = { polska: [[14.0, 48.95], [24.3, 54.9]], slowacja: [[16.8, 47.7], [22.6, 49.65]] };

const maly = () => matchMedia('(max-width: 820px)').matches;

export function stworzMape(pojemnik, { cel, motyw, naCel }) {
  const mapa = new Mapa({
    container: pojemnik, style: styl(motyw), center: [cel.lon, cel.lat + 0.02], zoom: TATRY.zoom,
    minZoom: 4.4, maxZoom: 14, maxBounds: [[6, 45], [32, 59]],
    attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    locale: {
      'NavigationControl.ZoomIn': 'Przybliż', 'NavigationControl.ZoomOut': 'Oddal',
      'GeolocateControl.FindMyLocation': 'Pokaż pogodę tam, gdzie jestem', 'GeolocateControl.LocationNotAvailable': 'Nie wiem, gdzie jesteś',
      'AttributionControl.ToggleAttribution': 'Źródła mapy', 'Map.Title': 'Mapa pogody',
    },
  });
  mapa.touchZoomRotate.disableRotation();
  mapa.addControl(new AttributionControl({ compact: true }), 'bottom-right');
  // Na małym ekranie podpis źródeł zwija się po chwili do guzika „i”, bo zasłaniałby legendę.
  if (maly()) setTimeout(() => pojemnik.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'), 5000);
  mapa.addControl(new NavigationControl({ showCompass: false }), 'top-right');
  const gps = new GeolocateControl({ showUserLocation: false, fitBoundsOptions: { maxZoom: 10 } });
  gps.on('geolocate', ({ coords }) => naCel({ lat: coords.latitude, lon: coords.longitude }));
  if (isSecureContext) mapa.addControl(gps, 'top-right'); // bez https przeglądarka i tak nie poda położenia

  // Pogodę rysujemy na płótnie w odwzorowaniu mapy i podkładamy pod granice oraz napisy.
  const nowePlotno = () => { const p = document.createElement('canvas'); p.width = SZER; p.height = WYS; return p; };
  const plotno = nowePlotno(), stare = nowePlotno(), nowe = nowePlotno(); // to, co widać, oraz dwie strony przenikania
  const ctx = plotno.getContext('2d'), ctxStare = stare.getContext('2d'), ctxNowe = nowe.getContext('2d');
  ctxStare.globalCompositeOperation = 'copy';
  const obraz = ctx.createImageData(SZER, WYS);
  const piksele = new Uint32Array(obraz.data.buffer);
  const platki = stworzPlatki(mapa), smugi = stworzSmugi(mapa);
  platki.motyw(motyw); smugi.motyw(motyw);
  let gotowa = false, etykieta = null, podpisane = [], nakladki = {}, odczyt = null;
  // Nie czekamy na „load”, bo on przychodzi dopiero po wszystkich kafelkach podkładu, a pogodę widać i bez nich.
  mapa.once('style.load', () => {
    mapa.addSource('pogoda', { type: 'canvas', canvas: plotno, coordinates: NAROZNIKI, animate: false });
    mapa.addLayer({ id: 'pogoda', type: 'raster', source: 'pogoda', paint: { 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, 'wojewodztwa');
    mapa.addLayer(platki.warstwa, 'wojewodztwa');
    mapa.addLayer(smugi.warstwa, 'wojewodztwa');
    gotowa = true;
    odswiez();
    for (const [zrodlo, cechy] of Object.entries(nakladki)) mapa.getSource(zrodlo).setData(cechy);
    podpisz();
  });
  const spokojnie = matchMedia('(prefers-reduced-motion: reduce)');
  let przenikanie = 0;
  /** Przekazuje płótno mapie; przy przenikaniu zostaje otwarte na kolejne klatki. */
  function wyslij() {
    if (!gotowa) return;
    const z = mapa.getSource('pogoda');
    z.play();
    mapa.once('render', () => { if (!przenikanie) z.pause(); });
    mapa.triggerRepaint();
  }
  /** plynnie: poprzedni obraz przechodzi w nowy, więc między godzinami nic nie skacze. */
  function odswiez(plynnie = false) {
    wypiszPodglad();
    rozmyjBrzeg(piksele);
    cancelAnimationFrame(przenikanie);
    przenikanie = 0;
    if (!plynnie || !gotowa || spokojnie.matches || document.hidden) { ctx.putImageData(obraz, 0, 0); wyslij(); return; }
    ctxStare.drawImage(plotno, 0, 0); // także obraz z niedokończonego przenikania
    ctxNowe.putImageData(obraz, 0, 0);
    const start = performance.now();
    const krok = (t) => {
      const u = Math.min(1, Math.max(0, (t - start) / PRZENIKANIE));
      ctx.globalCompositeOperation = 'copy'; ctx.globalAlpha = 1 - u; ctx.drawImage(stare, 0, 0);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = u; ctx.drawImage(nowe, 0, 0);
      przenikanie = u < 1 ? requestAnimationFrame(krok) : 0;
      wyslij();
    };
    przenikanie = requestAnimationFrame(krok);
  }
  function naklad(zrodlo, features) {
    nakladki[zrodlo] = { type: 'FeatureCollection', features };
    if (gotowa) mapa.getSource(zrodlo).setData(nakladki[zrodlo]);
  }

  // Liczby pod nazwami: bierzemy te miejscowości i szczyty, których podpisy naprawdę widać.
  function podpisz() {
    if (!gotowa) return;
    const widziane = new Map();
    for (const { layer, geometry, properties: p } of mapa.queryRenderedFeatures({ layers: PODPISY })) {
      if (geometry.type !== 'Point') continue;
      const [lon, lat] = geometry.coordinates;
      const nazwa = p['name:pl'] ?? p.name ?? '';
      if (!wSiatce(lon, lat)) continue;
      const [k, w] = doPiksela(lon, lat).map(Math.round);
      widziane.set(`${nazwa}${k}/${w}`, {
        punkt: [lon, lat], i: w * SZER + k, szczyt: layer.id === 'szczyty', ele: p.ele ?? null, linie: layer.id === 'miasta' ? 3 : nazwa.length > 13 && /[\s-]/.test(nazwa) ? 2 : 1,
      });
    }
    podpisane = [...widziane.values()];
    wypisz();
  }
  function wypisz() {
    naklad('wartosci', !etykieta ? [] : podpisane.map((p) => ({
      type: 'Feature', geometry: { type: 'Point', coordinates: p.punkt }, properties: { t: etykieta(p.i, p.szczyt ? p.ele : null), szczyt: p.szczyt, linie: p.linie },
    })).filter((f) => f.properties.t));
  }
  let odliczanie = 0;
  const niebawem = (ms) => { clearTimeout(odliczanie); odliczanie = setTimeout(podpisz, ms); };
  mapa.on('movestart', () => clearTimeout(odliczanie));
  mapa.on('moveend', () => niebawem(380)); // napisy pojawiają się z krótkim przenikaniem
  mapa.on('sourcedata', (e) => { if (e.sourceId === 'omt' && e.tile) niebawem(450); });

  // Pod myszką od razu widać wartość, bez klikania. Na dotyku tego nie ma, tam celuje się palcem.
  const podglad = el('div.podglad', { hidden: true, 'aria-hidden': 'true' });
  pojemnik.append(podglad);
  let myszka = null;
  function wypiszPodglad() {
    const gdzie = myszka && odczyt && wSiatce(myszka.lngLat.lng, myszka.lngLat.lat);
    const [k, w] = gdzie ? doPiksela(myszka.lngLat.lng, myszka.lngLat.lat).map(Math.round) : [];
    const stacja = gdzie && gotowa && mapa.queryRenderedFeatures(myszka.point, { layers: ['stacje'] })[0]?.properties.t;
    const t = stacja || (gdzie && odczyt(w * SZER + k));
    podglad.hidden = !t;
    if (!t) return;
    podglad.textContent = t;
    const zPrawej = myszka.point.x > pojemnik.clientWidth - 190;
    podglad.style.transform = `translate(${myszka.point.x + (zPrawej ? -14 : 14)}px, ${myszka.point.y + 16}px)${zPrawej ? ' translateX(-100%)' : ''}`;
  }
  if (matchMedia('(hover: hover)').matches) {
    mapa.on('mousemove', (e) => { myszka = mapa.isMoving() ? null : e; wypiszPodglad(); });
    for (const z of ['mouseout', 'movestart']) mapa.on(z, () => { myszka = null; wypiszPodglad(); });
  }

  const tekst = el('span.tabliczka-tekst');
  const znak = el('div.cel', {}, el('div.tabliczka', {}, tekst), el('div.celownik'));
  const marker = new Marker({ element: znak, anchor: 'bottom', offset: [0, 8], draggable: true }).setLngLat([cel.lon, cel.lat]).addTo(mapa);
  marker.on('dragend', () => { const { lng, lat } = marker.getLngLat(); naCel({ lat, lon: lng }); });
  mapa.on('click', (e) => naCel({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
  mapa.getCanvas().style.cursor = 'crosshair';

  return {
    /**
     * klatka: bajty natężenia, rodzaj: (numer piksela) → co pada albo null, gdy nie wiadomo.
     * gory: opad z modeli (gory.js), rysowany tylko tam, gdzie radar nic nie widzi. Zwraca, czy coś dodał.
     */
    pokazOpad(klatka, rodzaj, gory, plynnie) {
      smugi.pokaz(null);
      const barwy = TABLICE.opad;
      if (klatka) for (let i = 0; i < piksele.length; i++) piksele[i] = barwy[klatka[i]];
      else piksele.fill(0);
      let calosc = klatka, dodane = false;
      if (klatka && gory) {
        calosc = klatka.slice();
        for (let w = 0, i = 0; w < gory.wys; w++) for (let k = 0; k < gory.szer; k++, i++) {
          if (!gory.krycie[i]) continue;
          const j = (gory.w0 + w) * SZER + gory.k0 + k;
          if (klatka[j] !== BRAK && klatka[j] >= PROG) continue;
          piksele[j] = modelRGBA(gory.krycie[i]);
          if (gory.krycie[i] > 0.4) calosc[j] = gory.bajty[i];
          dodane = true;
        }
      }
      platki.pokaz(calosc, rodzaj);
      odswiez(plynnie);
      return dodane;
    },
    /** Pole ciągłe: temperatura, porywy albo chmury. smugi: {u, v}, gdy ma być widać kierunek wiatru. */
    pokazPole(nazwa, pole, od, wiatr) {
      const barwy = TABLICE[nazwa], koniec = barwy.length - 1;
      for (let i = 0; i < piksele.length; i++) { const n = pole[i] - od; piksele[i] = barwy[n < 0 ? 0 : n > koniec ? koniec : n]; }
      platki.pokaz(null, null);
      smugi.pokaz(wiatr ?? null);
      odswiez(true);
    },
    /** fn(numer piksela) → tekst przy myszce. */
    odczyt(fn) { odczyt = fn; wypiszPodglad(); },
    /** fn(numer piksela, wysokość szczytu albo null) → tekst pod nazwą. */
    etykiety(fn) { etykieta = fn; wypisz(); },
    stacje(lista) {
      naklad('stacje', lista.map((s) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [s.lon, s.lat] }, properties: { kolor: s.kolor, t: s.t } })));
    },
    motyw(m) {
      platki.motyw(m); smugi.motyw(m);
      const przemaluj = () => { for (const id of Object.keys(BARWY)) for (const [k, v] of Object.entries(farba(id, m))) mapa.setPaintProperty(id, k, v); };
      if (gotowa) przemaluj(); else mapa.once('style.load', przemaluj);
    },
    ustawCel({ lat, lon }, najedz) {
      marker.setLngLat([lon, lat]);
      if (najedz) mapa.easeTo({ center: [lon, lat], zoom: Math.max(mapa.getZoom(), 9) });
    },
    /** Ile dołu mapy zasłania pasek w telefonie: cel ma być na środku tego, co widać. */
    odstep(dol) { mapa.setPadding(dol ? { top: 60, bottom: dol, left: 0, right: 0 } : { top: 0, bottom: 0, left: 0, right: 0 }); },
    podpisz(t) { tekst.textContent = t; },
    /** Pod zasłoniętą mapą smugi wiatru nie muszą płynąć. */
    wstrzymaj(tak) { smugi.wstrzymaj(tak); },
    widok(ktory) {
      // Przyciski, warstwy i legenda leżą na mapie, więc kraj ma się zmieścić między nimi.
      if (KRAJE[ktory]) mapa.fitBounds(KRAJE[ktory], { padding: telefon.matches ? { top: 10, bottom: 16, left: 12, right: 12 } : maly() ? { top: 56, bottom: 60, left: 16, right: 48 } : { top: 56, bottom: 60, left: 16, right: 90 } });
      else mapa.easeTo(TATRY);
    },
  };
}
