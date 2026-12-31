# Pluvia Tatrensis

Prosta mapa pogody dla Tatr, Polski i Słowacji, z naciskiem na Zakopane: co było godzinę temu, co jest teraz, co będzie za godzinę
i jak zapowiadają się najbliższe trzy dni.
Nazwa po łacinie znaczy „tatrzański deszcz”.

## Uruchomienie

```
npm install
npm run dev
```

Strona otworzy się pod adresem http://localhost:5173.

Na telefonie w tej samej sieci wifi: `npm run telefon`, a potem adres komputera z portem 4200 (np. `http://192.168.1.35:4200`).
Przez zwykłe http przeglądarka nie pozwala na pracę bez zasięgu, własne położenie ani guzik udostępniania. To zadziała dopiero po https.

## Skąd są dane

| Co | Źródło | Warunki |
| --- | --- | --- |
| Deszcz na mapie, Polska (co 5 min, 1 km) | radary IMGW-PIB, produkt SRI | dane publiczne, wymagane podanie źródła |
| Deszcz na mapie, Słowacja (co 5 min) | radary SHMÚ, produkt CAPPI 2 km | CC BY 4.0 |
| Deszcz za godzinę | liczymy sami z ruchu opadów (`src/radar/nowcast.js`) | |
| Mapa na 3 dni: opad, wiatr, temperatura, chmury | pełne pola modelu ALADIN 2,3 km (ČHMÚ) z otwartego archiwum Open-Meteo | CC BY 4.0 |
| Śnieg czy deszcz na radarze | temperatura z ALADIN przeliczona na wysokość terenu (Mapterhorn) | jak wyżej |
| Ostrzeżenia | IMGW-PIB i SHMÚ przez MeteoAlarm | wymagane podanie źródła |
| Stopień zagrożenia lawinowego | biuletyn HZS (laviny.sk), tylko słowackie Tatry | patrz „Lawiny” |
| Szukanie miejsc | Open-Meteo Geocoding (GeoNames) | jak Open-Meteo |
| Nazwa i powiat klikniętego miejsca | Nominatim (OpenStreetMap) | najwyżej jedno pytanie na sekundę |
| Opad w górach, którego radar nie widzi | zgoda 6 modeli (Open-Meteo) | jak Open-Meteo |
| Pomiary na stacjach | IMGW-PIB i SHMÚ | jak wyżej |
| Modele: ALADIN, HARMONIE, ICON-EU, ECMWF, ARPEGE, GFS | Open-Meteo | bez opłat tylko do użytku niekomercyjnego |
| meteoblue | wymaga własnego klucza, patrz niżej | zależnie od umowy |
| Podkład mapy | OpenFreeMap, OpenStreetMap, Mapterhorn | wymagane podanie źródła |

## Mapa

- **Najbliższa godzina** pokazuje radar: co było godzinę temu, co jest teraz i co będzie za godzinę, co 5 minut. **Na 3 dni** pokazuje model ALADIN godzina po godzinie.
- Czas przesuwa się uchwytem na osi (`src/uchwyt.js`). Pokazuje godzinę i pogodę, robi się niebieski, gdy ma padać, a na Androidzie lekko drga co krok. Kto go jeszcze nie ruszał, temu kilka razy sam się zakołysze.
- Warstwy: czy pada, ile spadnie (deszcz i śnieg od teraz do wybranej godziny), wiatr (kolor to porywy, smugi to kierunek i siła), temperatura, chmury. Opisuje je `src/warstwy.js`, skale barw są w `src/radar/kolory.js`.
- Tryb nocny jest domyślny. Przełącznik obok godziny danych włącza jasny motyw (`src/motyw.js`), strona pamięta wybór.
- Na komputerze wartość widać od razu pod myszką, a spacja odtwarza mapę.
- Gwiazdka zapisuje miejsce w „Moich”. Cel jest też w adresie strony (`#49.2992/19.9496`), więc link prowadzi prosto do niego.
- Pola modelu czyta serwer (`worker/model.js`) i wysyła pocięte do naszej mapy, od 17 do ok. 150 kB na godzinę i warstwę.

- Kółka na mapach wiatru i temperatury to pomiary ze stacji w tych samych barwach co model, więc widać, gdzie model się myli.

## Niebo nad granią

Odpowiedź stoi na tle nieba nad Tatrami widzianymi z Gubałówki (`src/niebo.js`). To nie jest ozdobny obrazek, tylko pogoda o wybranej godzinie.

- Słońce i księżyc (razem z fazą) stoją tam, gdzie naprawdę (`src/slonce.js`), a w poziomie są trochę ściśnięte, żeby zmieściły się w pasku. Chmur jest tyle, ile w prognozie, a gdy ma padać, to pada deszcz albo śnieg.
- Grań jest policzona z modelu terenu: `python scripts/gran.py` zapisuje `src/gran.js`. Śnieg leży na niej od listopada do maja, to umowne.
- To samo niebo jest nad porównaniem prognoz i zmienia się razem z godziną pod palcem.
- Lewa strona jest przyciemniona, żeby biały napis dało się czytać także w południe. Rysowanie staje, gdy nieba nie widać, a przy włączonym „mniej ruchu” obraz jest nieruchomy.

## Wygląd

- Barwy, zaokrąglenia (`--r1`, `--r2`, `--r3`) i kolory ikon (`--i-…`) są na początku `src/style.css`, osobno dla nocy i dnia. Klasy `.na-jasnym` i `.na-ciemnym` wymuszają ikony na jasne albo ciemne tło bez względu na motyw.
- Ikony pogody (`src/ikony.js`) są kolorowe i dwutonowe, ikony guzików rysuje jedna kreska.
- Mapa jest tym jaśniejsza, im wyżej (`wysokosci` w `src/mapa.js`), więc Tatry widać bez żadnej warstwy.

## Telefon

Mapa zajmuje cały ekran, a na dole stoi pasek z odpowiedzią i czasem. Reszta jest w panelu, który wysuwa się palcem w górę (`src/telefon.js`).

- Panel to zwykłe przewijanie strony nad nieruchomą mapą, więc ma rozpęd i nie wymaga własnej obsługi gestów.
- Na mapie są tylko szukanie i jeden guzik. Pod nim czekają warstwy, legenda i widoki Tatry, Polska, Słowacja.
- Cel zmienia stuknięcie w mapę. Przeciąganie zawsze przesuwa samą mapę.

## Język

Strona jest dla ludzi z Zakopanego i turystów, nie dla meteorologów. Piszemy „nie pada”, a nie „sucho”; „wiatr do 50 km/h”, a nie „porywy”. Nazwy modeli pojawiają się tylko tam, gdzie wybiera się prognozę.

## Kiedy wyjść

`src/pora.js` ocenia każdą godzinę za dnia według wszystkich modeli i wskazuje najlepszy ciąg godzin.

- Liczą się: opad, burze, porywy (od 40 km/h gorzej, od 60 km/h źle), temperatura odczuwalna i mgła. Progi są umowne, do poprawienia na początku pliku i w funkcji `ocen`.
- Oficjalne ostrzeżenie wygrywa z modelami, bo te zaniżają wiatr na grani. Ostrzeżenia „w górach” działają od 1000 m n.p.m.
- Gdy ostrzeżeń nie udało się sprawdzić, strona mówi to wprost. Brak danych to nie to samo co brak zagrożenia.
- To ocena samej pogody. Lawin nie uwzględnia i nie zastępuje decyzji w terenie.

## Bez zasięgu

`public/sw.js` zapisuje w telefonie stronę, ostatnie prognozy, radar i obejrzane kafelki mapy. Działa tylko po zbudowaniu (`npm run build`, `npm run preview`), nie w `npm run dev`.

- Dane z pamięci zawsze mają pasek z godziną zapisu. Bez sieci działają tylko miejsca, które były już otwarte.
- Radarowi ufamy do 90 minut od ostatniego pomiaru, potem zostają same modele. Pomiary ze stacji znikają po 100 minutach.

## Śnieg i deszcz

- Na mapie płatki to śnieg, krople to deszcz. Radar mierzy tylko ilość wody, więc rodzaj opadu zgadujemy z temperatury (`src/warstwy.js`), a rysuje go `src/platki.js`.
- Znaki stoją w miejscu, w równej siatce przypiętej do mapy. Jedna kropla to deszcz do 1 mm na godzinę, dwie to od 1 mm, trzy to od 2,5 mm. Im mocniejszy śnieg, tym większy płatek.
- Deszcz podajemy w mm, śnieg w cm (`src/opad.js`). Przelicznik to 0,7 cm śniegu na 1 mm wody, taki sam jak w Open-Meteo.
- `public/wysokosci.bin` to gotowe wysokości terenu. Trzeba je zrobić od nowa (`node scripts/zrob-wysokosci.js`) tylko po zmianie siatki w `src/radar/siatka.js`.

## Opad z modeli w górach

Fioletowe pola to opad, którego radar nie widzi, ale przewidują go co najmniej 4 z 6 modeli (`src/gory.js`).
Rysujemy je tylko w Tatrach i okolicy, od ok. 700 m n.p.m. Im większa zgoda modeli, tym mocniejszy kolor.

Prognozę gór pobiera nasz serwer (`worker/gory.js`), raz na 3 godziny, i rozdaje tę samą kopię wszystkim urządzeniom.
Jedno pobranie to 300 punktów, a darmowy limit Open-Meteo to ok. 10 000 dziennie na cały dom.
Gdy limit się skończy, serwer daje starą kopię (do 12 godzin) i próbuje znowu dopiero po 15 minutach.
Na serwerze Cloudflare limit liczy się osobno dla konta, a u siebie dla adresu w sieci.

Wokół celu liczy się prognoza dokładnie dla niego, żeby mapa mówiła to samo co odpowiedź w panelu.

Próg wynika z pomiarów. Porównanie 24 słowackich stacji z radarem i modelami, co 3 godziny przez 14 dni (15–29 grudnia 2026), dla stacji powyżej 1000 m:

| Gdy radar nic nie widzi | Jak często naprawdę padało |
| --- | --- |
| żaden model nie widzi opadu | 3% |
| jeden dowolny model widzi opad | 39–45% |
| co najmniej 4 z 6 | 44% |
| wszystkie 6 | 57% |

Sam radar widział tam 36% opadów. To małe liczby (4 stacje, jeden grudzień), więc latem próg warto sprawdzić od nowa.

## Lawiny

Dla polskich Tatr strona pokazuje duży guzik do komunikatu TOPR, bez stopnia. Dla słowackich `worker/lawiny.js` podaje stopień z oficjalnego pliku HZS (CAAML).

- TOPR nie udostępnia stopnia jako API, a odczytywanie go z treści strony grozi pomyłką po zmianie jej wyglądu. Stopień może wrócić za zgodą TOPR, najlepiej z pliku do pobierania.
- Zbiorcze pliki `eaws_bulletins` z avalanche.report się tu nie nadają: `PL-02` to Babia Góra, a polskich Tatr w nich nie ma.

## Porównanie modeli

Guzik „Porównaj na 5 dni” otwiera wszystkie źródła pod sobą (`src/porownanie.js`).

- Przesuń myszką albo palcem po wykresach: godzina i odpowiedź u góry zmieniają się od razu.
- Klik w dzień (albo dwuklik w wykres) przybliża go do pojedynczych godzin. Drugi klik wraca do 5 dni.
- Na klawiaturze strzałki przesuwają o godzinę, a Page Up i Page Down o dobę. Esc zamyka.
- Wiersz „Razem” pokazuje, ile źródeł widzi opad w danej godzinie. Suma dnia pojawia się tylko wtedy, gdy model obejmuje cały dzień.

## meteoblue

1. Załóż konto i klucz API na meteoblue.com.
2. Skopiuj `.dev.vars.example` jako `.dev.vars` i wklej klucz po `METEOBLUE_KEY=`.
3. Uruchom stronę ponownie. Źródło samo pojawi się na liście.

Bez klucza strona działa normalnie, tylko bez tego źródła.

## Sprawdzanie

- `npm test`: czy z liczb wychodzi właściwa odpowiedź („Zacznie padać ok. …”), czy pola modelu trafiają we właściwe miejsce na mapie i czy ostrzeżenia trafiają do właściwego powiatu, a stopień lawinowy jest odczytany dobrze.
- `npm run sprawdz-mapy` (przy włączonej stronie): porównuje mapę wiatru z API modelu, a temperatury z pomiarami. 29 grudnia 2026 o 20:00 mapa odbiegała od 333 stacji średnio o 1,1°C.
- `npm run sprawdz-prognoze`: cofa się w czasie i porównuje prognozę na godzinę z tym, co radar potem naprawdę pokazał.

## Licencje bibliotek

`@openmeteo/file-reader` jest na licencji GPL-2.0. Używa go tylko serwer (`worker/`), do przeglądarki nie trafia.
Dopóki kod działa jako strona, to nic nie zmienia. Gdyby rozdawać komuś sam kod serwera, trzeba to zrobić na zasadach GPL.

## Publikacja

Strona działa na darmowym Cloudflare Workers, bez włączonego komputera.

1. Załóż darmowe konto na cloudflare.com i potwierdź adres e-mail.
2. `npx wrangler login`
3. `npm run deploy`

- **Kto może wejść:** każdy, bo `wrangler.jsonc` ma `"BEZ_KLUCZA": "tak"`. Po usunięciu tej linii i ponownym wgraniu wchodzi się tylko tajnym linkiem, który `npm run deploy` zapisuje w pliku `tajny-link.txt` (nie trafia do repozytorium).
- **Tajny link (gdy strona jest zamknięta):** bez niego serwer oddaje tylko ikony (`worker/brama.js`). Link ustawia ciasteczko na 400 dni, a każde wejście liczy je od nowa. Kto dostanie link, może podać go dalej. `npm run deploy -- --nowy-link` zmienia klucz i odcina wszystkich ze starym linkiem.
- **Guzik „Udostępnij”** wysyła zwykły adres, a gdy strona jest zamknięta, adres z tajnym linkiem.
- **Zaplecze** (`worker/zaplecze.js`) to Durable Object. Robi całą cięższą pracę, bo zwykły Worker ma w darmowym planie 10 ms na zapytanie, i trzyma wspólną pamięć (`worker/pamiec.js`).
- **Własny komputer:** skopiuj `.dev.vars.example` jako `.dev.vars`, wtedy wchodzi się bez linku.
- **Warunek:** Open-Meteo jest darmowe tylko dla stron bez reklam i opłat, więc Pluvia musi taka zostać.

Klucz meteoblue na serwerze ustawia się przez `npx wrangler secret put METEOBLUE_KEY`.
