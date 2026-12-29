// Zagrożenie lawinowe w Tatrach: stopień z komunikatów TOPR i HZS oraz link do całości.
import { el, godzina, dataDnia, MIN } from './pomoc.js';

const DOBA = 24 * 60 * MIN;
const NAZWY = ['', 'niskie', 'umiarkowane', 'znaczne', 'wysokie', 'bardzo wysokie'];
const ZMIANA = { rosnąca: 'zagrożenie rośnie', malejąca: 'zagrożenie maleje' };
export const wTatrach = ({ lat, lon }) => lat > 49.08 && lat < 49.36 && lon > 19.5 && lon < 20.4;
/** Latem nikt komunikatów nie wydaje, więc brak danych to wtedy nic dziwnego. */
const zima = (ms) => { const m = new Date(ms).getUTCMonth(); return m >= 10 || m <= 4; };

const doKiedy = (ms, teraz) => (godzina(ms) === '00:00' && ms - teraz < DOBA ? 'do północy' : dataDnia(ms) === dataDnia(teraz) || ms - teraz < 8 * 60 * MIN ? `do ${godzina(ms)}` : dataDnia(ms) === dataDnia(teraz + DOBA) ? `do jutra, ${godzina(ms)}` : `do ${dataDnia(ms)}`);

/** Najwyższy obowiązujący stopień po obu stronach Tatr albo 0. */
export const najwyzszyStopien = (dane, cel, teraz) => (!wTatrach(cel) ? 0
  : Math.max(0, ...[dane?.pl, dane?.sk].filter((x) => x && x.do > teraz && !(x.od > teraz)).map((x) => x.stopien)));

export function pokazLawiny(kontener, dane, cel, teraz) {
  const wazny = (x) => (x && x.do > teraz && !(x.od > teraz) ? x : null);
  const pl = wazny(dane?.pl), sk = wazny(dane?.sk);
  kontener.hidden = !wTatrach(cel) || !dane || (!pl && !sk && !zima(teraz));
  if (kontener.hidden) return;
  const wiersz = (gdzie, x, adres, szczegoly) => el('a.lawina', { href: adres, target: '_blank', rel: 'noreferrer' },
    el(`b.lawina-stopien${x ? `.lawina-${x.stopien}` : ''}`, {}, x ? x.stopien : '?'),
    el('span', {}, el('b', {}, x ? `Lawiny: zagrożenie ${NAZWY[x.stopien]}` : 'Lawiny: sprawdź komunikat'),
      el('span.lawina-opis', {}, [gdzie, ...(x ? szczegoly : ['nie znam aktualnego stopnia'])].filter(Boolean).join(', '))));
  const jutro = dane.skJutro;
  kontener.replaceChildren(
    wiersz('polskie Tatry (TOPR)', pl, 'https://lawiny.topr.pl/', pl && [ZMIANA[pl.tendencja], doKiedy(pl.do, teraz)]),
    wiersz('słowackie Tatry (HZS)', sk, 'https://laviny.sk/', sk && [
      sk.powyzej && `powyżej ${sk.powyzej} m`, jutro && jutro.stopien !== sk.stopien && `jutro ${jutro.stopien}`, doKiedy(sk.do, teraz)]),
  );
}
