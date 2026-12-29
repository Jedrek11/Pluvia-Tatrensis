// Odczyt map radarowych (HDF5): polskiej z IMGW i słowackiej z SHMÚ, i złożenie ich w jedną.
import * as hdf5 from 'jsfive';
import { przerzutujPolske, przerzutujSlowacje, BRAK } from './siatka.js';

/**
 * Zawartość tablicy z pliku. Oba radary zapisują ją w jednym spakowanym kawałku, więc rozpakowuje
 * go sama przeglądarka: wielokrotnie szybciej niż biblioteka, która czyta liczba po liczbie.
 */
async function tablica(bufor, zbior, Typ) {
  const o = zbior._dataobjects;
  const jeden = o.chunks?.every((c, i) => c === o.shape[i]) && o.filter_pipeline?.length === 1;
  if (!jeden) return zbior.value;
  const w = new DataView(bufor);
  const wezel = o._chunk_address;
  const dlugosc = w.getUint32(wezel + 24, true);
  const gdzie = Number(w.getBigUint64(wezel + 32 + 8 * (o.shape.length + 1), true));
  const strumien = new Blob([new Uint8Array(bufor, gdzie, dlugosc)]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Typ(await new Response(strumien).arrayBuffer());
}

/** Tam, gdzie widzą oba radary, bierzemy większy opad: jeden zagląda tam, gdzie drugiemu przeszkadzają góry. */
export async function wczytajMape(polska, slowacja) {
  const fp = new hdf5.File(polska);
  const mapa = przerzutujPolske(await tablica(polska, fp.get('dataset1/data1/data'), Float32Array), fp.get('where').attrs);
  if (!slowacja) return mapa;
  const fs = new hdf5.File(slowacja);
  const { gain, offset } = fs.get('dataset1/what').attrs;
  const sk = przerzutujSlowacje(await tablica(slowacja, fs.get('dataset1/data1/data'), Uint8Array), fs.get('where').attrs, gain, offset);
  for (let i = 0; i < mapa.length; i++) {
    if (sk[i] === BRAK) continue;
    if (mapa[i] === BRAK || sk[i] > mapa[i]) mapa[i] = sk[i];
  }
  return mapa;
}

/** Znacznik czasu w nazwach plików: RRRRMMDDGGMM w UTC. */
export const naZnacznik = (ms) => new Date(ms).toISOString().slice(0, 16).replace(/[-T:]/g, '');
