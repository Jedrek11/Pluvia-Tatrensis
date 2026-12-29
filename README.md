# Pluvia Tatrensis

Prosta mapa deszczu dla Tatr, Polski i Słowacji, z naciskiem na Zakopane: co było godzinę temu, co jest teraz, co będzie za godzinę.
Nazwa po łacinie znaczy „tatrzański deszcz”.

## Uruchomienie

```
npm install
npm run dev
```

Strona otworzy się pod adresem http://localhost:5173.

## Skąd są dane

| Co | Źródło | Warunki |
| --- | --- | --- |
| Deszcz na mapie, Polska (co 5 min, 1 km) | radary IMGW-PIB, produkt SRI | dane publiczne, wymagane podanie źródła |
| Deszcz na mapie, Słowacja (co 5 min) | radary SHMÚ, produkt CAPPI 2 km | CC BY 4.0 |
| Deszcz za godzinę | liczymy sami z ruchu opadów (`src/radar/nowcast.js`) | |
| Śnieg czy deszcz na mapie | temperatura z ICON-EU (Open-Meteo) przeliczona na wysokość terenu (Mapterhorn) | jak Open-Meteo i Mapterhorn |
| Opad w górach, którego radar nie widzi | zgoda 6 modeli (Open-Meteo) | jak Open-Meteo |
| Pomiary na stacjach | IMGW-PIB i SHMÚ | jak wyżej |
| Modele: ALADIN, HARMONIE, ICON-EU, ECMWF, ARPEGE, GFS | Open-Meteo | bez opłat tylko do użytku niekomercyjnego |
| meteoblue | wymaga własnego klucza, patrz niżej | zależnie od umowy |
| Podkład mapy | OpenFreeMap, OpenStreetMap, Mapterhorn | wymagane podanie źródła |

## Śnieg i deszcz

- Na mapie płatki to śnieg, krople to deszcz. Radar mierzy tylko ilość wody, więc rodzaj opadu zgadujemy z temperatury (`src/snieg.js`), a rysuje go `src/platki.js`.
- Deszcz podajemy w mm, śnieg w cm (`src/opad.js`). Przelicznik to 0,7 cm śniegu na 1 mm wody, taki sam jak w Open-Meteo.
- `public/wysokosci.bin` to gotowe wysokości terenu. Trzeba je zrobić od nowa (`node scripts/zrob-wysokosci.js`) tylko po zmianie siatki w `src/radar/siatka.js`.

## Opad z modeli w górach

Fioletowe pola to opad, którego radar nie widzi, ale przewidują go co najmniej 4 z 6 modeli (`src/gory.js`).
Rysujemy je tylko w Tatrach i okolicy, od ok. 700 m n.p.m. Im większa zgoda modeli, tym mocniejszy kolor.

Próg wynika z pomiarów. Porównanie 24 słowackich stacji z radarem i modelami, co 3 godziny przez 14 dni (15–29 grudnia 2026), dla stacji powyżej 1000 m:

| Gdy radar nic nie widzi | Jak często naprawdę padało |
| --- | --- |
| żaden model nie widzi opadu | 3% |
| jeden dowolny model widzi opad | 39–45% |
| co najmniej 4 z 6 | 44% |
| wszystkie 6 | 57% |

Sam radar widział tam 36% opadów. To małe liczby (4 stacje, jeden grudzień), więc latem próg warto sprawdzić od nowa.

## Porównanie modeli

Guzik „Porównaj na 5 dni” otwiera wszystkie źródła pod sobą (`src/porownanie.js`).

- Przesuń myszką albo palcem po wykresach: godzina i odpowiedź u góry zmieniają się od razu.
- Klik w dzień (albo dwuklik w wykres) przybliża go do pojedynczych godzin. Drugi klik wraca do 5 dni.
- Na klawiaturze strzałki przesuwają o godzinę, a Page Up i Page Down o dobę. Esc zamyka.
- „Zgoda modeli” pokazuje, ile źródeł widzi opad w danej godzinie. Suma dnia pojawia się tylko wtedy, gdy model obejmuje cały dzień.

## meteoblue

1. Załóż konto i klucz API na meteoblue.com.
2. Skopiuj `.dev.vars.example` jako `.dev.vars` i wklej klucz po `METEOBLUE_KEY=`.
3. Uruchom stronę ponownie. Źródło samo pojawi się na liście.

Bez klucza strona działa normalnie, tylko bez tego źródła.

## Sprawdzanie

- `npm test`: czy z liczb wychodzi właściwa odpowiedź („Zacznie padać ok. …”).
- `npm run sprawdz-prognoze`: cofa się w czasie i porównuje prognozę na godzinę z tym, co radar potem naprawdę pokazał.

## Publikacja

Projekt jest gotowy pod Cloudflare Workers (`npm run deploy`, wymaga zalogowania w wranglerze).
Klucz meteoblue na serwerze ustawia się przez `npx wrangler secret put METEOBLUE_KEY`.
