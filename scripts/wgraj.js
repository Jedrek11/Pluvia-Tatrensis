// Wgrywa stronę na serwer razem z tajnym kluczem. Gdy strona jest zamknięta, zapisuje gotowy link w tajny-link.txt,
// a gdy otwarta ("BEZ_KLUCZA": "tak" w wrangler.jsonc), podaje zwykły adres.
// `npm run deploy -- --nowy-link` zmienia klucz: stary link przestaje wpuszczać kogokolwiek.
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const TAJNE = '.tajne.json', LINK = 'tajny-link.txt'; // oba pliki są w .gitignore
if (!existsSync(TAJNE) || process.argv.includes('--nowy-link')) writeFileSync(TAJNE, JSON.stringify({ KLUCZ: randomBytes(16).toString('base64url') }));
const { KLUCZ } = JSON.parse(readFileSync(TAJNE, 'utf8'));

execSync('npx vite build', { stdio: 'inherit' });
const wynik = execSync(`npx wrangler deploy --secrets-file ${TAJNE}`, { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] });
console.log(wynik);
const adres = wynik.match(/https:\/\/[\w.-]+\.workers\.dev/)?.[0];
if (!adres) throw new Error('Wgrane, ale nie widzę adresu strony. Jest w panelu Cloudflare, w Workers & Pages.');
if (/^\s*"vars".*"BEZ_KLUCZA": "tak"/m.test(readFileSync('wrangler.jsonc', 'utf8'))) console.log(`Gotowe. Strona jest otwarta dla wszystkich: ${adres}`);
else {
  writeFileSync(LINK, `${adres}/wejdz/${KLUCZ}\n`);
  console.log(`Gotowe. Tajny link jest w pliku ${LINK}.`);
}
