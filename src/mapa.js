import { Map as Mapa, Marker, NavigationControl, GeolocateControl, AttributionControl, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import adresWatku from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { NAROZNIKI, SZER, WYS, BRAK, PROG } from './radar/siatka.js';
import { TABLICA, modelRGBA } from './radar/kolory.js';
import { el } from './pomoc.js';
import { stworzPlatki } from './platki.js';

setWorkerUrl(adresWatku);

const NAZWA = ['coalesce', ['get', 'name:pl'], ['get', 'name']];
const ATRAMENT = '#1d2f29';
const OBWODKA = { 'text-halo-color': 'rgba(246,249,247,.92)', 'text-halo-width': 1.4 };
const omt = (id, type, warstwa, reszta) => ({ id, type, source: 'omt', 'source-layer': warstwa, ...reszta });
const miejsce = (id, klasa, minzoom, rozmiar, font, kolor = ATRAMENT) =>
  omt(id, 'symbol', 'place', {
    minzoom, filter: ['==', ['get', 'class'], klasa],
    layout: {
      'text-field': NAZWA, 'text-font': [font], 'text-size': rozmiar, 'text-padding': 6,
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 99], 'text-max-width': 8,
    },
    paint: { 'text-color': kolor, ...OBWODKA },
  });

const STYL = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    teren: {
      type: 'raster-dem', tiles: ['https://tiles.mapterhorn.com/{z}/{x}/{y}.webp'], encoding: 'terrarium',
      tileSize: 512, maxzoom: 12, attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>',
    },
  },
  layers: [
    { id: 'tlo', type: 'background', paint: { 'background-color': '#e9eeea' } },
    omt('las', 'fill', 'landcover', { filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': '#cddacf', 'fill-opacity': 0.75 } }),
    omt('zabudowa', 'fill', 'landuse', { filter: ['==', ['get', 'class'], 'residential'], paint: { 'fill-color': '#dcdfdb' } }),
    {
      id: 'rzezba', type: 'hillshade', source: 'teren',
      paint: {
        'hillshade-shadow-color': '#39534a', 'hillshade-highlight-color': '#ffffff', 'hillshade-accent-color': '#5d746b',
        'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 5, 0.2, 9, 0.38],
      },
    },
    omt('woda', 'fill', 'water', { paint: { 'fill-color': '#c3cfd2' } }),
    omt('rzeki', 'line', 'waterway', { minzoom: 8, paint: { 'line-color': '#b3c2c6', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.5, 13, 1.6] } }),
    omt('drogi', 'line', 'transportation', {
      minzoom: 7, filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary'], true, false],
      paint: { 'line-color': '#ffffff', 'line-opacity': 0.85, 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.6, 10, 1.4, 14, 5] },
    }),
    omt('ulice', 'line', 'transportation', {
      minzoom: 12, filter: ['match', ['get', 'class'], ['tertiary', 'minor'], true, false],
      paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 12, 0.6, 15, 4] },
    }),
    omt('szlaki', 'line', 'transportation', {
      minzoom: 12, filter: ['==', ['get', 'class'], 'path'],
      paint: { 'line-color': '#8b9b92', 'line-width': 0.8, 'line-dasharray': [3, 2] },
    }),
    omt('wojewodztwa', 'line', 'boundary', { filter: ['==', ['get', 'admin_level'], 4], paint: { 'line-color': '#7d8f87', 'line-width': 0.6, 'line-opacity': 0.55 } }),
    omt('granice', 'line', 'boundary', {
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
      paint: { 'line-color': '#40564d', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 1.1, 10, 2] },
    }),
    omt('szczyty', 'symbol', 'mountain_peak', {
      minzoom: 10.5,
      layout: {
        'text-field': ['concat', '▲\n', NAZWA, ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['get', 'ele']], ' m'], '']],
        'text-font': ['Noto Sans Regular'], 'text-size': 10.5, 'text-padding': 10, 'symbol-sort-key': ['-', 0, ['coalesce', ['get', 'ele'], 0]],
      },
      paint: { 'text-color': '#4a4036', ...OBWODKA },
    }),
    miejsce('wsie', 'village', 9.5, 11.5, 'Noto Sans Regular', '#40544c'),
    miejsce('miasteczka', 'town', 7, ['interpolate', ['linear'], ['zoom'], 7, 11, 12, 15], 'Noto Sans Regular'),
    miejsce('miasta', 'city', 4, ['interpolate', ['linear'], ['zoom'], 5, 12, 10, 18], 'Noto Sans Bold'),
  ],
};

const TATRY = { center: [20.0, 49.3], zoom: 8.7 };
const KRAJE = { polska: [[14.0, 48.95], [24.3, 54.9]], slowacja: [[16.8, 47.7], [22.6, 49.65]] };

export function stworzMape(pojemnik, { cel, naCel }) {
  const mapa = new Mapa({
    container: pojemnik, style: STYL, ...TATRY,
    minZoom: 4.4, maxZoom: 14, maxBounds: [[6, 45], [32, 59]],
    attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    locale: {
      'NavigationControl.ZoomIn': 'Przybliż', 'NavigationControl.ZoomOut': 'Oddal',
      'GeolocateControl.FindMyLocation': 'Celuj w moje położenie', 'GeolocateControl.LocationNotAvailable': 'Położenie niedostępne',
      'AttributionControl.ToggleAttribution': 'Źródła mapy', 'Map.Title': 'Mapa opadów',
    },
  });
  mapa.touchZoomRotate.disableRotation();
  mapa.addControl(new AttributionControl({ compact: true }), 'bottom-right');
  mapa.addControl(new NavigationControl({ showCompass: false }), 'top-right');
  const gps = new GeolocateControl({ showUserLocation: false, fitBoundsOptions: { maxZoom: 10 } });
  gps.on('geolocate', ({ coords }) => naCel({ lat: coords.latitude, lon: coords.longitude }));
  mapa.addControl(gps, 'top-right');

  // Deszcz rysujemy na płótnie w odwzorowaniu mapy i podkładamy pod granice oraz napisy.
  const plotno = document.createElement('canvas');
  plotno.width = SZER; plotno.height = WYS;
  const ctx = plotno.getContext('2d');
  const obraz = ctx.createImageData(SZER, WYS);
  const piksele = new Uint32Array(obraz.data.buffer);
  const platki = stworzPlatki(mapa);
  let gotowa = false;
  mapa.on('load', () => {
    mapa.addSource('deszcz', { type: 'canvas', canvas: plotno, coordinates: NAROZNIKI, animate: false });
    mapa.addLayer({ id: 'deszcz', type: 'raster', source: 'deszcz', paint: { 'raster-fade-duration': 0, 'raster-resampling': 'linear' } }, 'wojewodztwa');
    mapa.addLayer(platki.warstwa, 'wojewodztwa');
    gotowa = true;
    odswiez();
  });
  function odswiez() {
    if (!gotowa) return;
    const z = mapa.getSource('deszcz');
    z.play();
    mapa.once('render', () => z.pause());
    mapa.triggerRepaint();
  }

  const tekst = el('span.tabliczka-tekst');
  const znak = el('div.cel', {}, el('div.tabliczka', {}, tekst), el('div.celownik'));
  const marker = new Marker({ element: znak, anchor: 'bottom', offset: [0, 13], draggable: true }).setLngLat([cel.lon, cel.lat]).addTo(mapa);
  marker.on('dragend', () => { const { lng, lat } = marker.getLngLat(); naCel({ lat, lon: lng }); });
  mapa.on('click', (e) => naCel({ lat: e.lngLat.lat, lon: e.lngLat.lng }));
  mapa.getCanvas().style.cursor = 'crosshair';

  return {
    /**
     * rodzaj: funkcja z snieg.js albo null, gdy nie wiadomo, czy to śnieg.
     * gory: opad z modeli (gory.js). Rysujemy go tylko tam, gdzie radar nic nie widzi. Zwraca, czy coś dodał.
     */
    pokazDeszcz(klatka, rodzaj, gory) {
      if (klatka) for (let i = 0; i < piksele.length; i++) piksele[i] = TABLICA[klatka[i]];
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
      ctx.putImageData(obraz, 0, 0);
      platki.pokaz(calosc, rodzaj);
      odswiez();
      return dodane;
    },
    ustawCel({ lat, lon }, najedz) {
      marker.setLngLat([lon, lat]);
      if (najedz) mapa.easeTo({ center: [lon, lat], zoom: Math.max(mapa.getZoom(), 9) });
    },
    podpisz(t) { tekst.textContent = t; },
    widok(ktory) {
      // Na telefonie u góry mapy leżą przyciski i legenda, więc kraj ma się zmieścić pod nimi.
      const gora = matchMedia('(max-width: 820px)').matches ? 128 : 16;
      if (KRAJE[ktory]) mapa.fitBounds(KRAJE[ktory], { padding: { top: gora, bottom: 16, left: 16, right: 16 } });
      else mapa.easeTo(TATRY);
    },
  };
}
