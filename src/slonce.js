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
