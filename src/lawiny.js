// Zagrożenie lawinowe w Tatrach: guzik do komunikatu TOPR i stopień słowackiego HZS.
import { el, godzina, dataDnia, MIN } from './pomoc.js';

const DOBA = 24 * 60 * MIN;
const NAZWY = ['', 'niskie', 'umiarkowane', 'znaczne', 'wysokie', 'bardzo wysokie'];
export const wTatrach = ({ lat, lon }) => lat > 49.08 && lat < 49.36 && lon > 19.5 && lon < 20.4;
/** Latem nikt komunikatów nie wydaje, więc brak danych to wtedy nic dziwnego. */
const zima = (ms) => { const m = new Date(ms).getUTCMonth(); return m >= 10 || m <= 4; };

const doKiedy = (ms, teraz) => (godzina(ms) === '00:00' && ms - teraz < DOBA ? 'do północy' : dataDnia(ms) === dataDnia(teraz) || ms - teraz < 8 * 60 * MIN ? `do ${godzina(ms)}` : dataDnia(ms) === dataDnia(teraz + DOBA) ? `do jutra, ${godzina(ms)}` : `do ${dataDnia(ms)}`);

const wazny = (x, teraz) => (x && x.do > teraz && !(x.od > teraz) ? x : null);
/** Obowiązujący stopień po słowackiej stronie Tatr albo 0. */
export const stopienSlowacki = (dane, cel, teraz) => (wTatrach(cel) && wazny(dane?.sk, teraz)?.stopien) || 0;

export function pokazLawiny(kontener, topr, dane, cel, teraz) {
  const sk = wazny(dane?.sk, teraz);
  kontener.hidden = topr.hidden = !wTatrach(cel) || (!sk && !zima(teraz));
  if (kontener.hidden) return;
  const jutro = dane?.skJutro;
  const szczegoly = sk ? [sk.powyzej && `powyżej ${sk.powyzej} m`, jutro && jutro.stopien !== sk.stopien && `jutro ${jutro.stopien}`, doKiedy(sk.do, teraz)] : ['nie znam aktualnego stopnia'];
  kontener.replaceChildren(
    el('a.lawina', { href: 'https://laviny.sk/', target: '_blank', rel: 'noreferrer' },
      el(`b.lawina-stopien${sk ? `.lawina-${sk.stopien}` : ''}`, {}, sk ? sk.stopien : '?'),
      el('span', {}, el('b', {}, sk ? `Słowackie Tatry: zagrożenie ${NAZWY[sk.stopien]}` : 'Słowackie Tatry: sprawdź komunikat HZS'),
        el('span.lawina-opis', {}, [sk && 'lawiny, według HZS', ...szczegoly].filter(Boolean).join(', ')))),
  );
}
