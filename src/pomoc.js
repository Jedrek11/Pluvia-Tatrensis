export const MIN = 60_000;

const zegar = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit' });
const dzien = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'long', day: 'numeric', month: 'long' });
const data = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' });
export const godzina = (ms) => zegar.format(ms);
export const nazwaDnia = (ms) => dzien.format(ms);
export const dataDnia = (ms) => data.format(ms);

export const liczba = (v, po = 1) => v.toLocaleString('pl-PL', { maximumFractionDigits: po, minimumFractionDigits: 0 });
export const stopnie = (t) => `${Math.round(t) === 0 ? 0 : Math.round(t)}°`.replace('-', '−');

/** el('p.klasa', {atrybuty}, dzieci…): zawsze przez textContent, więc obcy tekst jest bezpieczny. */
export function el(opis, atrybuty = {}, ...dzieci) {
  const [znacznik, ...klasy] = opis.split('.');
  const e = document.createElement(znacznik || 'div');
  if (klasy.length) e.className = klasy.join(' ');
  for (const [k, v] of Object.entries(atrybuty)) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...dzieci.flat().filter((d) => d != null && d !== false));
  return e;
}

export function odlegloscKm(a, b) {
  const r = Math.PI / 180;
  const s = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(s));
}
