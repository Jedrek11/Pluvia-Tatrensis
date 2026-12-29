// Siatka modelu ALADIN (CHMI): odwzorowanie stożkowe Lamberta, oczko ok. 2,3 km.
// Wspólne dla pośrednika, który wycina z niej Polskę i Słowację, i dla strony, która nakłada ją na mapę.
const R = 6371229;
const D2R = Math.PI / 180;
const FI0 = 46.244 * D2R, LAM0 = 17 * D2R;
const N = Math.sin(FI0);
const F = (Math.cos(FI0) * Math.tan(Math.PI / 4 + FI0 / 2) ** N) / N;
const RO0 = R * F / Math.tan(Math.PI / 4 + FI0 / 2) ** N;

function lambert(lon, lat) {
  const ro = R * F / Math.tan(Math.PI / 4 + (lat * D2R) / 2) ** N;
  const t = N * (lon * D2R - LAM0);
  return [ro * Math.sin(t), RO0 - ro * Math.cos(t)];
}

export const NX = 1053, NY = 837;
const [X0, Y0] = lambert(1.3339996, 38.598984);
const [X1, Y1] = lambert(34.322952, 56.153156);
export const OCZKO = (X1 - X0) / (NX - 1);
export const OCZKO_Y = (Y1 - Y0) / (NY - 1);

/** Ułamkowa pozycja (kolumna, wiersz) w pełnej siatce; wiersze rosną na północ. */
export function doSiatki(lon, lat) {
  const [x, y] = lambert(lon, lat);
  return [(x - X0) / OCZKO, (y - Y0) / OCZKO_Y];
}

// Wycinek obejmujący naszą mapę (12,6–25,6° E, 47,6–55,6° N) z zapasem jednego oczka.
const rogi = [];
for (let i = 0; i <= 20; i++) for (const lat of [47.6, 55.6]) rogi.push(doSiatki(12.6 + (13 * i) / 20, lat));
for (let i = 0; i <= 20; i++) for (const lon of [12.6, 25.6]) rogi.push(doSiatki(lon, 47.6 + (8 * i) / 20));
export const K0 = Math.max(0, Math.floor(Math.min(...rogi.map((r) => r[0]))) - 1);
export const W0 = Math.max(0, Math.floor(Math.min(...rogi.map((r) => r[1]))) - 1);
export const SZER_A = Math.min(NX, Math.ceil(Math.max(...rogi.map((r) => r[0]))) + 2) - K0;
export const WYS_A = Math.min(NY, Math.ceil(Math.max(...rogi.map((r) => r[1]))) + 2) - W0;
/** Kierunek wiatru przesyłamy z co drugiego oczka. */
export const SZER_W = Math.ceil(SZER_A / 2), WYS_W = Math.ceil(WYS_A / 2);
