// Jednorazowo: wysokości terenu w siatce radaru, potrzebne, żeby odróżnić śnieg w górach od deszczu w dolinach.
// Wynik: public/wysokosci.bin (bajt = 12 m, różnice w wierszu, deflate). Dane: Mapterhorn.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import sharp from 'sharp'; // instaluje się razem z wranglerem
import { SZER, WYS, doPiksela, pikselDoMerc } from '../src/radar/siatka.js';

const Z = 7, BOK = 512, N = 2 ** Z;
const [xL, yG] = pikselDoMerc(-0.5, -0.5), [xP, yD] = pikselDoMerc(SZER - 0.5, WYS - 0.5);
const skala = (N * BOK) / 1;
const suma = new Float64Array(SZER * WYS), ile = new Uint16Array(SZER * WYS);
for (let ty = Math.floor(yG * N); ty <= Math.floor(yD * N); ty++) for (let tx = Math.floor(xL * N); tx <= Math.floor(xP * N); tx++) {
  const o = await fetch(`https://tiles.mapterhorn.com/${Z}/${tx}/${ty}.webp`);
  if (!o.ok) { console.log('brak kafla', tx, ty, o.status); continue; }
  const { data, info } = await sharp(Buffer.from(await o.arrayBuffer())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let r = 0; r < info.height; r++) for (let c = 0; c < info.width; c++) {
    const mx = (tx * BOK + ((c + 0.5) * BOK) / info.width) / skala, my = (ty * BOK + ((r + 0.5) * BOK) / info.height) / skala;
    const k = Math.floor(((mx - xL) / (xP - xL)) * SZER), w = Math.floor(((my - yG) / (yD - yG)) * WYS);
    if (k < 0 || w < 0 || k >= SZER || w >= WYS) continue;
    const i = (r * info.width + c) * info.channels;
    suma[w * SZER + k] += data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768;
    ile[w * SZER + k]++;
  }
}
const bajty = new Uint8Array(SZER * WYS);
let puste = 0;
for (let i = 0; i < bajty.length; i++) {
  if (!ile[i]) { puste++; continue; }
  bajty[i] = Math.max(0, Math.min(255, Math.round(suma[i] / ile[i] / 12)));
}
for (const [n, lat, lon] of [['Zakopane', 49.2992, 19.9496], ['Łomnica', 49.1953, 20.2131], ['Poprad', 49.05, 20.3], ['Kraków', 50.06, 19.94], ['Gdańsk', 54.35, 18.65]]) {
  const [x, y] = doPiksela(lon, lat).map(Math.round);
  console.log(n, bajty[y * SZER + x] * 12, 'm');
}
const roznice = bajty.map((b, i) => (i % SZER ? b - bajty[i - 1] : b));
const plik = deflateSync(roznice, { level: 9 });
writeFileSync(new URL('../public/wysokosci.bin', import.meta.url), plik);
console.log(`${SZER}×${WYS}, bez danych: ${puste}, ${(plik.length / 1024).toFixed(0)} kB`);
