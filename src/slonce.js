// Wschód i zachód słońca (uproszczone równania NOAA, dokładność ok. minuty). Góry mogą zasłonić słońce wcześniej.
const RAD = Math.PI / 180, DOBA = 86_400_000, J2000 = Date.UTC(2000, 0, 1, 12);

export function slonce(ms, lat, lon) {
  const n = Math.round((ms - J2000) / DOBA + lon / 360);
  const poludnie0 = n - lon / 360;
  const M = (357.5291 + 0.98560028 * poludnie0) % 360;
  const C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
  const L = (M + C + 180 + 102.9372) % 360;
  const poludnie = poludnie0 + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * L * RAD);
  const d = Math.asin(Math.sin(L * RAD) * Math.sin(23.4397 * RAD));
  const cosH = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * Math.sin(d)) / (Math.cos(lat * RAD) * Math.cos(d));
  const H = Math.acos(Math.max(-1, Math.min(1, cosH))) / RAD / 360;
  return { wschod: J2000 + (poludnie - H) * DOBA, zachod: J2000 + (poludnie + H) * DOBA };
}

// --- Położenie na niebie: do rysunku nad granią, więc wystarczy dokładność ok. pół stopnia ---
const NACHYLENIE = 23.4397 * RAD;
const dni = (ms) => (ms - J2000) / DOBA;
/** Z długości i szerokości ekliptycznej na wysokość i azymut (stopnie, azymut od północy). */
function naNiebie(l, b, ms, lat, lon) {
  const ra = Math.atan2(Math.sin(l) * Math.cos(NACHYLENIE) - Math.tan(b) * Math.sin(NACHYLENIE), Math.cos(l));
  const dek = Math.asin(Math.sin(b) * Math.cos(NACHYLENIE) + Math.cos(b) * Math.sin(NACHYLENIE) * Math.sin(l));
  const H = (280.16 + 360.9856235 * dni(ms) + lon) * RAD - ra, f = lat * RAD;
  return {
    wys: Math.asin(Math.sin(f) * Math.sin(dek) + Math.cos(f) * Math.cos(dek) * Math.cos(H)) / RAD,
    azymut: (Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(f) - Math.tan(dek) * Math.cos(f)) / RAD + 180 + 360) % 360,
  };
}
function dlugoscSlonca(d) {
  const M = (357.5291 + 0.98560028 * d) * RAD;
  return M + (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M)) * RAD + 102.9372 * RAD + Math.PI;
}
export const gdzieSlonce = (ms, lat, lon) => naNiebie(dlugoscSlonca(dni(ms)), 0, ms, lat, lon);
/** faza: 0 nów, 0,5 pełnia, 1 znowu nów. oswietlenie: jaka część tarczy świeci. */
export function gdzieKsiezyc(ms, lat, lon) {
  const d = dni(ms), M = (134.963 + 13.064993 * d) * RAD, F = (93.272 + 13.22935 * d) * RAD;
  const l = (218.316 + 13.176396 * d) * RAD + 6.289 * RAD * Math.sin(M), b = 5.128 * RAD * Math.sin(F);
  const kat = (((l - dlugoscSlonca(d)) / (2 * Math.PI)) % 1 + 1) % 1;
  return { ...naNiebie(l, b, ms, lat, lon), faza: kat, oswietlenie: (1 - Math.cos(kat * 2 * Math.PI)) / 2 };
}
