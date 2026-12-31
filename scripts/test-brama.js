import test from 'node:test';
import assert from 'node:assert/strict';
import { brama } from '../worker/brama.js';

const KLUCZ = 'bardzo-Tajny_klucz123', env = { KLUCZ };
const dalej = async () => new Response('<p>mapa</p>', { headers: { 'content-type': 'text/html' } });
const wejdz = (sciezka, naglowki = {}, e = env, d = dalej) => brama(new Request(`https://pluvia.example.workers.dev${sciezka}`, { headers: { accept: 'text/html', ...naglowki } }), e, d);
const zKluczem = { cookie: `inne=1; pluvia-klucz=${KLUCZ}` };

test('bez linku nie wejdzie nikt: ani na stronę, ani po dane, ani po pliki', async () => {
  for (const s of ['/', '/api/stacje', '/api/link', '/assets/index.js', '/sw.js', '/manifest.webmanifest', '/wysokosci.bin', '/wejdz/zly', '/wejdz/', `/wejdz/${KLUCZ}x`, `/x/ikona.svg`, `/?klucz=${KLUCZ}`]) {
    const o = await wejdz(s, {}, env, () => assert.fail(`przeszło: ${s}`));
    assert.equal(o.status, 403, s);
    assert.ok(!(await o.text()).includes(KLUCZ) && !o.headers.has('set-cookie'));
  }
  for (const c of ['pluvia-klucz=', 'pluvia-klucz=zly', `xpluvia-klucz=${KLUCZ}`, `pluvia-klucz=${KLUCZ.slice(1)}`]) assert.equal((await wejdz('/', { cookie: c })).status, 403, c);
});

test('gdy na serwerze nie ma klucza, strona jest zamknięta, a nie otwarta', async () => {
  for (const e of [{}, { KLUCZ: '' }]) for (const s of ['/', '/wejdz/', '/wejdz/undefined']) assert.equal((await wejdz(s, { cookie: 'pluvia-klucz=undefined' }, e)).status, 403);
  assert.equal((await wejdz('/', { cookie: 'pluvia-klucz=' }, { KLUCZ: '' })).status, 403);
});

test('tajny link wpuszcza i znika z adresu, a potem wystarcza ciasteczko', async () => {
  const o = await wejdz(`/wejdz/${KLUCZ}`);
  assert.deepEqual([o.status, o.headers.get('location')], [302, '/']);
  assert.match(o.headers.get('set-cookie'), /HttpOnly; SameSite=Lax; Secure$/);
  const strona = await wejdz('/', { cookie: o.headers.get('set-cookie').split(';')[0] });
  assert.deepEqual([strona.status, await strona.text(), strona.headers.get('x-robots-tag')], [200, '<p>mapa</p>', 'noindex, nofollow']);
  assert.ok(strona.headers.has('set-cookie')); // każde wejście przedłuża ważność
  assert.equal((await (await wejdz('/api/link', zKluczem)).json()).link, `/wejdz/${KLUCZ}`);
});

test('ikona na ekranie iPhone’a otwiera stronę tajnym linkiem, a Android zwykłym adresem', async () => {
  const plik = async () => Response.json({ start_url: '/' });
  const start = async (ua) => (await (await wejdz('/manifest.webmanifest', { ...zKluczem, 'user-agent': ua }, env, plik)).json()).start_url;
  assert.equal(await start('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605 Version/26.0 Mobile Safari/604.1'), `/wejdz/${KLUCZ}`);
  assert.equal(await start('Mozilla/5.0 (Linux; Android 16) AppleWebKit/537 Chrome/143.0 Mobile Safari/537.36'), '/');
});

test('otwarta strona wpuszcza bez linku, nie zdradza klucza i nie ukrywa się przed wyszukiwarkami', async () => {
  for (const e of [{ BEZ_KLUCZA: 'tak' }, { BEZ_KLUCZA: 'tak', KLUCZ }]) {
    const o = await wejdz('/', {}, e);
    assert.deepEqual([o.status, o.headers.get('x-robots-tag'), o.headers.get('set-cookie')], [200, null, null]);
    assert.equal((await (await wejdz('/api/link', zKluczem, e)).json()).link, null);
    const stary = await wejdz(`/wejdz/${KLUCZ}`, {}, e); // stare linki i ikony dalej prowadzą na stronę
    assert.deepEqual([stary.status, stary.headers.get('location'), stary.headers.get('set-cookie')], [302, '/', null]);
  }
});
