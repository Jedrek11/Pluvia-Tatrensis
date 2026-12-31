// Brama: strona jest otwarta dla wszystkich (env.BEZ_KLUCZA = "tak") albo wpuszcza tylko z tajnym linkiem. Adres /wejdz/<klucz> zapisuje klucz w ciasteczku i przenosi na stronę,
// a bez ciasteczka nie otworzy się nic poza ikonami. Bez ustawionego klucza brama jest zamknięta dla wszystkich.
const CIASTKO = 'pluvia-klucz';
const NA_ILE = 400 * 24 * 3600; // s; tyle najdłużej pozwala Chrome, a każde wejście liczy od nowa
const JAWNE = /^\/(ikona[\w-]*\.(svg|png)|apple-touch-icon\.png)$/; // telefon pobiera je sam, bez ciasteczek
const UKRYTE = { 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'same-origin' };

const skrot = async (tekst) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(tekst)));
/** Porównanie, które zawsze trwa tyle samo, więc z czasu odpowiedzi nie da się zgadywać klucza. */
async function zgodne(a, b) {
  const [x, y] = await Promise.all([skrot(a), skrot(b)]);
  return x.reduce((roznica, v, i) => roznica | (v ^ y[i]), 0) === 0;
}
const zCiastek = (zadanie) => (zadanie.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${CIASTKO}=`))?.slice(CIASTKO.length + 1) ?? '';
const ciastko = (klucz, url) => `${CIASTKO}=${klucz}; Path=/; Max-Age=${NA_ILE}; HttpOnly; SameSite=Lax${url.protocol === 'https:' ? '; Secure' : ''}`;

const ZAMKNIETE = `<!doctype html><html lang="pl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pluvia</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:.4rem;padding:1.5rem;box-sizing:border-box;text-align:center;background:linear-gradient(#0c1a24,#1d3a49);color:#eef5f6;font:1.05rem/1.5 system-ui,sans-serif}img{width:84px;border-radius:20px}h1{margin:.6rem 0 0;font-size:1.6rem}p{margin:0;max-width:22rem;color:#b9cbd1}</style>
<img src="/ikona.svg" alt=""><h1>Tu wchodzi się z linku</h1><p>Otwórz stronę linkiem, który ktoś Ci wysłał. Jeśli go nie masz, poproś o niego.</p></html>`;
const zamkniete = (zadanie) => zadanie.headers.get('accept')?.includes('text/html')
  ? new Response(ZAMKNIETE, { status: 403, headers: { ...UKRYTE, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
  : Response.json({ blad: 'wejście tylko z linkiem' }, { status: 403, headers: { ...UKRYTE, 'cache-control': 'no-store' } });

/**
 * Sprawdza gościa, a wpuszczonemu oddaje to, co przygotuje `dalej`.
 * env.KLUCZ to tajny klucz z serwera; env.BEZ_KLUCZA = "tak" otwiera bramę: w sieci z wrangler.jsonc, u siebie z .dev.vars.
 * Otwarta brama nadal przyjmuje stare tajne linki, żeby zapisane ikony i zakładki działały.
 */
export async function brama(zadanie, env, dalej) {
  const url = new URL(zadanie.url), otwarta = env.BEZ_KLUCZA === 'tak';
  if (JAWNE.test(url.pathname)) return dalej();
  const zLinku = url.pathname.match(/^\/wejdz\/([\w-]+)\/?$/)?.[1];
  if (zLinku && (otwarta || (env.KLUCZ && await zgodne(zLinku, env.KLUCZ)))) {
    // Miejsce po znaku # zostaje w adresie, bo przeglądarka przenosi je sama.
    return new Response(null, { status: 302, headers: { ...UKRYTE, location: '/', 'cache-control': 'no-store', ...(!otwarta && { 'set-cookie': ciastko(env.KLUCZ, url) }) } });
  }
  if (!otwarta && !(env.KLUCZ && await zgodne(zCiastek(zadanie), env.KLUCZ))) return zamkniete(zadanie);
  const link = otwarta ? null : `/wejdz/${env.KLUCZ}`;
  if (url.pathname === '/api/link') return Response.json({ link }, { headers: { 'cache-control': 'no-store' } });
  const o = await dalej();
  const typ = o.headers.get('content-type') ?? '';
  // Ikona na ekranie iPhone'a ma osobne ciasteczka, więc musi otwierać stronę od razu tajnym linkiem.
  if (link && url.pathname === '/manifest.webmanifest' && o.ok && /Safari/.test(zadanie.headers.get('user-agent')) && !/Chrome|Chromium|Android/.test(zadanie.headers.get('user-agent'))) {
    return Response.json({ ...await o.json(), start_url: link }, { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'no-store' } });
  }
  if (otwarta || !typ.includes('text/html')) return o; // otwartą stronę wyszukiwarki mogą pokazywać
  const strona = new Response(o.body, o);
  for (const [k, v] of Object.entries(UKRYTE)) strona.headers.set(k, v);
  strona.headers.append('set-cookie', ciastko(env.KLUCZ, url));
  return strona;
}
