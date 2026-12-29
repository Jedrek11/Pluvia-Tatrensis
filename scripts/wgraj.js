// Wgrywa stronę na serwer razem z tajnym kluczem i zapisuje gotowy link w tajny-link.txt.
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
writeFileSync(LINK, `${adres}/wejdz/${KLUCZ}\n`);
console.log(`Gotowe. Tajny link jest w pliku ${LINK}.`);
