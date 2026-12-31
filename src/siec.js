// Praca bez zasięgu od strony okna: rejestracja sw.js i pasek mówiący, z kiedy są dane.
import { godzina, dataDnia, MIN } from './pomoc.js';

export function wlaczPraceBezSieci() {
  // W trybie deweloperskim zapisane pliki tylko by przeszkadzały.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register('/sw.js');
      const { active } = await navigator.serviceWorker.ready;
      const adresy = performance.getEntriesByType('resource').map((r) => r.name).filter((a) => a.startsWith(location.origin));
      active.postMessage({ typ: 'dograj', adresy: ['/', '/wysokosci.bin', ...adresy] });
    } catch (e) { console.error('praca bez sieci', e); }
  });
}

/** Kiedy zapisano odpowiedź, jeśli to kopia, a nie świeże dane. */
export const zapisano = (odpowiedz) => Number(odpowiedz.headers.get('x-pluvia-zapis')) || null;

export function pokazBrakSieci(pasek, zapis, teraz) {
  pasek.hidden = !zapis;
  if (!zapis) return;
  const minut = Math.round((teraz - zapis) / MIN);
  const kiedy = minut < 2 ? 'przed chwilą' : dataDnia(zapis) === dataDnia(teraz) ? `dziś o ${godzina(zapis)}` : `${new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', weekday: 'long', day: 'numeric', month: 'numeric' }).format(zapis)} o ${godzina(zapis)}`;
  pasek.textContent = `Nie udało się pobrać świeżych danych. Prognoza zapisana ${kiedy}, od tego czasu pogoda i ostrzeżenia mogły się zmienić.`;
}
