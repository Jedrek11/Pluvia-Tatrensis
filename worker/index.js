// Wejście do serwera: sprawdza, czy wolno wejść, oddaje pliki strony, a dane bierze z zaplecza.
import { brama } from './brama.js';
export { Zaplecze } from './zaplecze.js';

export default {
  fetch: (zadanie, env) => brama(zadanie, env, () => {
    if (!new URL(zadanie.url).pathname.startsWith('/api/')) return env.PLIKI.fetch(zadanie);
    if (zadanie.method !== 'GET') return Response.json({ blad: 'tylko GET' }, { status: 405 });
    return env.ZAPLECZE.get(env.ZAPLECZE.idFromName('tatry'), { locationHint: 'eeur' }).fetch(zadanie.url);
  }),
};
