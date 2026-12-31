// Praca bez zasięgu: w górach sieć znika, a ostatnia prognoza dalej jest coś warta.
// Zapisana kopia wraca z nagłówkiem x-pluvia-zapis, więc strona może powiedzieć, z której jest godziny.
const STRONA = 'pluvia-strona-1', DANE = 'pluvia-dane-1', MAPA = 'pluvia-mapa-1';
const LIMIT = { [STRONA]: 80, [DANE]: 260, [MAPA]: 400 };
const CIERPLIWOSC = 6000; // przy słabym zasięgu nie czekamy dłużej, jeśli mamy kopię

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const nazwa of await caches.keys()) if (nazwa.startsWith('pluvia-') && !(nazwa in LIMIT)) await caches.delete(nazwa);
  await self.clients.claim();
})()));

async function zapisz(nazwa, klucz, odpowiedz) {
  if (odpowiedz.status !== 200) return;
  const naglowki = new Headers(odpowiedz.headers);
  naglowki.set('x-pluvia-zapis', Date.now());
  naglowki.delete('content-encoding'); // treść jest już rozpakowana
  naglowki.delete('content-length');
  const c = await caches.open(nazwa);
  try { await c.put(klucz, new Response(await odpowiedz.blob(), { status: 200, headers: naglowki })); } catch { return; } // brak miejsca
  if (Math.random() < 0.1) {
    const klucze = await c.keys();
    await Promise.all(klucze.slice(0, Math.max(0, klucze.length - LIMIT[nazwa])).map((k) => c.delete(k)));
  }
}

/** Najpierw sieć; gdy milczy albo się ślimaczy, zapisana kopia. */
async function najpierwSiec(e, nazwa, klucz = e.request) {
  const siec = fetch(e.request).then((o) => { e.waitUntil(zapisz(nazwa, klucz, o.clone())); return o; });
  const kopia = await caches.match(klucz, { cacheName: nazwa, ignoreVary: true });
  if (!kopia) return siec;
  siec.catch(() => {});
  const wynik = await Promise.race([siec.catch(() => null), new Promise((r) => setTimeout(r, CIERPLIWOSC, null))]);
  return wynik?.ok || wynik?.status === 403 ? wynik : kopia; // 403: ktoś zmienił tajny link i stary już nie wpuszcza
}
/** Dla rzeczy, które się nie zmieniają: pliki z odciskiem w nazwie, konkretne godziny modelu, kafelki mapy. */
async function najpierwKopia(e, nazwa) {
  const kopia = await caches.match(e.request, { cacheName: nazwa, ignoreVary: true });
  if (kopia) return kopia;
  const o = await fetch(e.request);
  e.waitUntil(zapisz(nazwa, e.request, o.clone()));
  return o;
}

self.addEventListener('fetch', (e) => {
  const { request: z } = e;
  if (z.method !== 'GET') return;
  const u = new URL(z.url);
  if (u.origin === location.origin) {
    // Tajny link musi dojść do serwera, bo dopiero on wpuszcza; bez zasięgu wystarczy zapisana strona.
    if (u.pathname.startsWith('/wejdz/')) return e.respondWith(fetch(z).catch(() => caches.match('/', { cacheName: STRONA, ignoreVary: true })));
    if (z.mode === 'navigate') return e.respondWith(najpierwSiec(e, STRONA, '/'));
    if (u.pathname.startsWith('/assets/')) return e.respondWith(najpierwKopia(e, STRONA));
    if (/^\/api\/(model\/\d+|radar\/(pl|sk))\//.test(u.pathname)) return e.respondWith(najpierwKopia(e, DANE));
    if (u.pathname === '/api/link') return;
    if (u.pathname.startsWith('/api/')) return e.respondWith(najpierwSiec(e, DANE));
    if (u.pathname !== '/sw.js') return e.respondWith(najpierwSiec(e, STRONA));
  } else if (u.hostname === 'api.open-meteo.com') e.respondWith(najpierwSiec(e, DANE));
  else if (['tiles.openfreemap.org', 'tiles.mapterhorn.com'].includes(u.hostname)) {
    e.respondWith(/\.(pbf|webp|png)$/.test(u.pathname) ? najpierwKopia(e, MAPA) : najpierwSiec(e, MAPA));
  }
});

// Przy pierwszej wizycie strona wczytuje się, zanim ten plik zacznie działać, więc potem dogrywamy, czego brakuje.
self.addEventListener('message', (e) => {
  if (e.data?.typ !== 'dograj') return;
  e.waitUntil((async () => {
    const c = await caches.open(STRONA);
    for (const adres of e.data.adresy) {
      const klucz = new URL(adres, location.origin);
      if (klucz.origin !== location.origin || klucz.pathname.startsWith('/api/') || await c.match(klucz.pathname)) continue;
      try { await zapisz(STRONA, klucz.pathname, await fetch(klucz)); } catch { /* następnym razem */ }
    }
  })());
});
