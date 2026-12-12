# Testy ręczne wspólne dla programów View

Plan testów ręcznych tego, co mają wszystkie programy rodziny View (Start View, CAD View, PDF
View, Part View, Photo View, CIQ View, FITS View, GED View, MORSE Editor, SELforge, SELect, CAN
View, CAM View, Signal View, Build View, Flow View, PC View): instalacja, start i koniec pracy,
ochrona adresu, aktualizacja, Pomoc › O programie, okno według manifestu, motyw i język, pomoc,
dotyk i zerwane połączenie. Kod tego jest w View-Shell (`shell/`, `upgrade/`, `about/`) albo
w każdym programie tak samo (`src/server/index.ts`, View-Shell `server/siteGuard.ts`, `packaging/`). Plany
programów (`docs/testy-manualne.md` w ich repozytoriach) odsyłają tutaj po identyfikatorach
`TM-WSP-…` i nie powtarzają tych przypadków; przechodzi się je dla każdego programu osobno.

Stan na 2026-12-11 (shell 2.4). Manifest interfejsu: [manifest-interfejsu.md](manifest-interfejsu.md);
aktualizacja: [upgrade/README.md](../upgrade/README.md); O programie:
[about/README.md](../about/README.md); narzędzia agenta: [tools/tm/README.md](../tools/tm/README.md).
Na końcu: [braki funkcjonalne](#braki-funkcjonalne).

## Jak używać

- **Jeden przebieg = jeden program w jednym środowisku** z macierzy niżej. Na początek przebiegu
  skopiuj ten plik razem z planem programu (np. `testy-2026-12-12-fits-win-dotyk.md`) i wpisz
  nagłówek: program, wersja (Pomoc › O programie), system, pakiet, przeglądarka, mysz czy dotyk.
- W przypadkach `<id>` to polecenie programu (`fits-viewer`, `cad-viewer`, `start-view`…),
  `<Program>` jego nazwa (FITS View), `<repo>` repozytorium (FITS-View), `<wersja>` wersja pakietu.
- Przy każdym przypadku zaznacz pole tego sposobu obsługi, którym go przeszedłeś (`- [x] mysz`),
  i dopisz w tym samym wierszu wynik: **OK**, **BŁĄD** (nie działa jak w „Wynik”), **BRAK**
  (funkcji nie ma), **NIE DOTYCZY** (program tego nie ma z założenia, np. klucz w adresie) albo
  **NIE WYKONANO** (z powodem), z krótką notatką: co zrobiłeś, co się stało, zrzut, jeśli trzeba.
  Przykład: `- [x] dotyk — BŁĄD: po przytrzymaniu nic się nie dzieje`.
- Przypadek z jednym polem `- [ ]` nie zależy od sposobu obsługi; robi się go raz na system.
- „Dotyk” znaczy: bez myszy i bez klawiatury fizycznej (laptop dotykowy z odłożoną klawiaturą,
  tablet). „Dotyk (emulowany)” to emulacja Playwright w [tools/tm](../tools/tm/README.md).
- **Wykonanie** mówi, kto przechodzi przypadek: **agent** — da się na Linuksie narzędziami
  `tools/tm` (Xvfb, Chromium z Playwright, pakiet AppImage bez instalacji); **człowiek** — wymaga
  Windows albo macOS, prawdziwego ekranu dotykowego, instalacji pakietu (sudo, pkexec, instalator)
  albo sprzętu. Dopisek w nawiasie mówi, którą część robi drugi. Agent zaznacza przypadki
  „człowiek” jako NIE WYKONANO, „wymaga człowieka” ([tools/tm/BRIEF.md](../tools/tm/BRIEF.md)).
- Przypadki oznaczone **(znany brak)** opisują funkcję, której według kodu jeszcze nie ma;
  sprawdź, czy dalej jej nie ma, i zaznacz BRAK albo OK, gdy się pojawiła.
- BŁĄD i BRAK przenieś potem do TODO programu albo, gdy dotyczy kodu View-Shell, do zgłoszenia
  w View-Shell.

### Macierz środowisk

| system | pakiet (z `make packages`, katalog `artefacts/release-<tag>/`) | uruchomienie | wejście |
|---|---|---|---|
| Linux (Debian/Ubuntu) | `<id>_<wersja>_amd64.deb` | menu aplikacji „<Program>”, `<id> PLIK` | mysz i klawiatura |
| Linux (inna dystrybucja) | `<id>-<wersja>-x86_64.AppImage` | `./<id>-…AppImage PLIK` | mysz i klawiatura |
| Windows 10/11 | `<id>-<wersja>-win64-setup.exe` | menu Start, `<id>.exe`, „Otwórz za pomocą” | mysz i klawiatura; dotyk (laptop dotykowy) |
| Windows 10/11 | `<id>-<wersja>-win64.zip` | `<id>.exe` z rozpakowanego katalogu | mysz i klawiatura |
| macOS (Apple silicon, Intel) | `<id>-<wersja>-macos-arm64.tar.gz` (`-macos-x64`) | `install.sh`, `<id> --app PLIK` | mysz/gładzik i klawiatura |
| dowolny, przeglądarka | jak wyżej, `--no-open`, adres otwarty w Chrome, Firefox, Edge, Safari | | mysz; tablet przez sieć nie działa (program słucha tylko 127.0.0.1) |
| agent (`tools/tm`) | AppImage, bez instalacji | `Session(…)`: `--no-open --port N`, Chromium Playwright na Xvfb `:99` | mysz i klawiatura (Playwright); dotyk emulowany |

Minimalny zestaw na wydanie programu: agent na AppImage (wszystkie przypadki „agent”), Linux
`.deb` z myszą, Windows `setup.exe` z myszą i z dotykiem, macOS z gładzikiem. Pełny: wszystkie
wiersze.

### Dane testowe

| skrót | co | skąd |
|---|---|---|
| **D-PLIK** | plik albo folder, który program otwiera (FITS View: obraz `.fits`, CAD View: `.dxf`…) | z „Danych testowych” planu programu; bez planu: plik z jego `test/` lub `e2e/` |
| **D-STARY** | pakiet poprzedniego wydania programu (AppImage, `.deb`, `setup.exe`, tar.gz) | `artefacts/release-<poprzedni tag>/` programu albo jego `<repo>-release` na GitHubie |
| **D-GPL** | program na własnej licencji: CAD View (`docs/about.json` `"license": "GPL-3.0-only"`) | pakiet CAD View |
| **D-KLUCZ** | program z kluczem w adresie: Start View, CAN View, CAM View, Flow View (`?k=`), SELforge (`?t=`) | ich pakiety |

Sieć: przypadki aktualizacji i O programie pytają GitHub o wydanie (`<repo>-release`, bez
klucza; limit 60 zapytań na godzinę z jednego adresu). Bez sieci zanotuj to w wyniku.

---

## 1. Instalacja i usunięcie

#### TM-WSP-INS-01 Pakiet .deb

**Wykonanie:** człowiek (agent: tylko zawartość, `dpkg-deb -c` / `-I`)

**Warunki:** Linux Debian lub Ubuntu bez programu, pakiet `.deb`.

1. `sudo apt install ./<id>_<wersja>_amd64.deb`.
2. Uruchom z menu aplikacji „<Program>”; potem w terminalu `<id> --version`, `<id> --help`.
3. `dpkg -L <id> | grep -E 'LICENSE|THIRD-PARTY|\.desktop$'`.
4. `sudo apt remove <id>`.

**Wynik:** program w `/opt/<id>`, polecenie `/usr/bin/<id>`, pozycja i ikona w menu; z menu otwiera
się okno własne (`<id> --app`, TM-WSP-START-02); `--version` podaje tę samą wersję co Pomoc ›
O programie; w `/opt/<id>/share/doc/<id>/` są `LICENSE` i `THIRD-PARTY-NOTICES.txt`; po usunięciu
nie ma pozycji w menu ani `/opt/<id>` (zostaje tylko `~/.cache/<id>`).
- [ ]

#### TM-WSP-INS-02 AppImage

**Wykonanie:** agent

**Warunki:** Linux bez instalacji programu.

1. `chmod +x <id>-<wersja>-x86_64.AppImage`, `./<id>-…AppImage D-PLIK`.
2. `./<id>-…AppImage --version`; przenieś plik do innego katalogu (ze spacją w nazwie) i uruchom
   stamtąd.

**Wynik:** D-PLIK otwarty w przeglądarce (albo w oknie własnym z `--app`); wersja taka jak w Pomoc ›
O programie; działa z dowolnego miejsca, także ze spacją w ścieżce, bez instalacji i bez sudo.
- [ ]

#### TM-WSP-INS-03 Instalator Windows

**Wykonanie:** człowiek

**Warunki:** Windows 10 lub 11 bez programu, konto bez praw administratora.

1. Uruchom `<id>-<wersja>-win64-setup.exe`; przy SmartScreen „Więcej informacji › Uruchom mimo
   to”; zaznacz skrót na pulpicie.
2. Uruchom z menu Start, potem ze skrótu.
3. Prawy klik na D-PLIK › Otwórz za pomocą › <Program> (dla programów z typem pliku: FITS View
   `.fits`, CAD View `.dxf`…); przeciągnij D-PLIK na skrót.
4. Odinstaluj w Ustawienia › Aplikacje.

**Wynik:** instalacja w `%LOCALAPPDATA%\Programs\<id>` bez pytania o hasło administratora;
program w oknie własnym (WebView2, bez paska adresu i kart); „Otwórz za pomocą” ma <Program>,
a domyślny program dla tego typu się nie zmienia; plik otwiera się od razu; po odinstalowaniu nie
ma pozycji w menu Start, skrótu ani wpisu w „Otwórz za pomocą”.
- [ ] mysz
- [ ] dotyk

#### TM-WSP-INS-04 Windows: archiwum zip

**Wykonanie:** człowiek

1. Rozpakuj `<id>-<wersja>-win64.zip` do katalogu ze spacją w nazwie (`C:\Program testowy`).
2. Uruchom `<id>.exe`, otwórz D-PLIK; potem `bin\<id>.cmd` (konsola z dziennikiem) i
   `bin\<id>.cmd --app`.
3. Zajrzyj do `%LOCALAPPDATA%\<id>\<id>.log`.

**Wynik:** działa bez instalacji i ze spacją w ścieżce; `.cmd` pokazuje konsolę z dziennikiem
i adresem `listening on http://127.0.0.1:…`; dziennik ostatniego startu jest w `%LOCALAPPDATA%`;
w katalogu są `LICENSE.txt` i `THIRD-PARTY-NOTICES.txt`.
- [ ]

#### TM-WSP-INS-05 macOS: tar.gz i install.sh

**Wykonanie:** człowiek

1. W Terminalu `tar xzf <id>-<wersja>-macos-arm64.tar.gz`, `cd <id>-<wersja>-macos-arm64`,
   `./install.sh --user`; na drugim koncie (albo po usunięciu) `./install.sh` (pyta o hasło).
2. `<id> --app D-PLIK` (Chrome, Edge albo Chromium), potem `<id> D-PLIK` (Safari).
3. Gdy macOS odmawia uruchomienia `node`: `xattr -dr com.apple.quarantine ~/.local/opt/<id>`.

**Wynik:** `--user` instaluje do `~/.local/opt/<id>` i `~/.local/bin/<id>` bez hasła, bez `--user`
do `/opt/<id>` i `/usr/local/bin/<id>`; program działa w oknie własnym i w Safari; skróty z Cmd
albo Ctrl działają (zanotuj, który modyfikator).
- [ ]

## 2. Start i koniec pracy

#### TM-WSP-START-01 Start z menu, z pliku i z --no-open

**Wykonanie:** agent (krok 1, menu po instalacji: człowiek)

1. Uruchom program z menu aplikacji (menu Start, Launchpad) bez pliku.
2. `<id> D-PLIK` z terminala.
3. `<id> --no-open --port 5401` (agent: port ze swojego zakresu); otwórz wypisany adres
   w przeglądarce; zamknij kartę i poczekaj 30 s; zakończ Ctrl+C.
4. `<id> --help`, `<id> --version`, `<id> --nie-ma-takiej`.

**Wynik:** bez pliku pusty program z czynnym menu Plik (otwarcie z okna); z plikiem plik otwarty
od razu; z `--no-open` w terminalu `<id> <wersja>` i `listening on http://127.0.0.1:5401/`
(z `?k=…` albo `?t=…` w programach D-KLUCZ), przeglądarka się nie otwiera, program działa po
zamknięciu karty aż do Ctrl+C; `--help` opisuje opcje (`--app`, `--port`, `--host`, `--no-open`;
SELect `--no-browser`; PC View jest usługą bez `--no-open`), nieznana opcja kończy się
komunikatem i kodem 2.
- [ ]

#### TM-WSP-START-02 Okno własne programu

**Wykonanie:** agent (Linux: Chromium jako `chromium` w PATH, ekran `:99`; Windows WebView2 i macOS: człowiek)

1. `<id> --app D-PLIK`; na Windows `<id>.exe` (skrót z menu Start).
2. Otwórz drugi plik tym samym poleceniem, gdy pierwsze okno jest otwarte.
3. Uruchom `--app` tam, gdzie nie ma Edge, Chrome ani Chromium (Linux: PATH bez nich).

**Wynik:** okno bez paska adresu i kart (Linux i macOS: Chromium, Chrome albo Edge w trybie `--app`
z profilem `~/.cache/<id>/app-profile`, okno ok. 1600 × 1000; Windows: WebView2, bez WebView2
Runtime okno Edge albo Chrome); bez żadnej z tych przeglądarek strona w domyślnej przeglądarce;
pierwsze uruchomienie nie pyta o logowanie ani synchronizację przeglądarki; drugie okno otwiera
się obok pierwszego.
- [ ] mysz
- [ ] dotyk

#### TM-WSP-START-03 Koniec pracy po zamknięciu okna

**Wykonanie:** agent (krok 4, uśpienie komputera: człowiek)

1. `<id> D-PLIK` (bez `--no-open`); odśwież stronę (F5).
2. Zamknij kartę (okno) i w ciągu 10 s otwórz ten sam adres; zamknij znowu i poczekaj 20 s;
   sprawdź `ps` (po PID z dziennika) i `ss -ltn`.
3. `<id> D-PLIK` z `BROWSER=true` (strona się nie otwiera) i poczekaj 2,5 minuty.
4. Laptop: program otwarty, uśpij komputer na kilka minut, obudź.

**Wynik:** odświeżenie i powrót w ciągu 15 s działają dalej (ta sama usługa); ok. 15 s po zamknięciu
ostatniej strony proces kończy się i port jest wolny; bez żadnej strony kończy po ok. 2 minutach;
po uśpieniu strona łączy się znowu (program czeka na nią do 2 minut od obudzenia, nie kończy
pracy w chwili obudzenia).
- [ ]

## 3. Ochrona adresu

#### TM-WSP-SEC-01 Adres bez klucza i z obcego Host

**Wykonanie:** agent

**Warunki:** program uruchomiony z `--no-open --port 5401`.

1. Programy D-KLUCZ: otwórz wypisany adres bez `?k=…` (`?t=…`), potem z innym kluczem.
2. Każdy program: `curl -si http://127.0.0.1:5401/api/about` (bez klucza w D-KLUCZ: z nim),
   potem to samo z `-H 'Host: obcy.example:5401'`, z `-H 'Origin: http://obcy.example'` i
   z `-H 'Sec-Fetch-Site: cross-site'`.
3. `ss -ltn | grep 5401`; z innego komputera w sieci `http://<adres-IP>:5401/`.

**Wynik:** bez klucza (albo z cudzym) strona nie dostaje danych i mówi, że brak klucza, nie że
program nie działa; żądanie z obcym Host, Origin albo `Sec-Fetch-Site: cross-site` dostaje 403
z powodem (`not this server (Host)`, `another site's page (Origin)`…), zwykłe żądanie 200; nasłuch
tylko na `127.0.0.1`, z innego komputera adres nie odpowiada.
- [ ]

## 4. Aktualizacja

#### TM-WSP-UPD-01 Nowsze wydanie w okienku i instalacja

**Wykonanie:** agent (AppImage D-STARY skopiowany do katalogu przebiegu; `.deb`, `setup.exe` i tar.gz: człowiek)

**Warunki:** zainstalowany (albo skopiowany AppImage) D-STARY; na GitHubie jest nowsze wydanie
programu; sieć.

1. Uruchom D-STARY z D-PLIK i poczekaj na okienko w prawym dolnym rogu.
2. Później; uruchom jeszcze raz; Pomiń tę wersję; uruchom jeszcze raz.
3. Usuń `~/.cache/<id>/upgrade.json` (Windows `%LOCALAPPDATA%\<id>\`), uruchom; Co nowego;
   Aktualizuj.
4. Uruchom nową wersję; Pomoc › O programie.

**Wynik:** okienko „Jest <Program> <wersja>” z Aktualizuj (podpowiedź z wielkością pobrania),
Później, Pomiń tę wersję i Co nowego (strona wydania); Później chowa je do następnego startu,
Pominięta wersja nie wraca; Aktualizuj pokazuje „Pobieram… %”, „Instaluję…”, „Zainstalowana
<wersja>” i Uruchom nową wersję, który otwiera ten sam plik w nowej wersji w nowym oknie, a stare
się zamyka. AppImage: nowy plik pod tą samą ścieżką; `.deb`: pyta o hasło (pkexec); Windows:
„Pobrana <wersja>”, okno się zamyka, instalator działa bez pytań, otwiera się nowa wersja (gdy
są niezapisane zmiany, najpierw prośba o zapis); macOS: nowy `install.sh` (dla `/opt` pyta
o hasło). Program z repozytorium (checkout) albo z rozpakowanego zip: tylko informacja
„Zaktualizuj tak, jak była zainstalowana”. Pakiet o złej sumie SHA-256 nie jest instalowany.
- [ ] mysz
- [ ] dotyk

#### TM-WSP-UPD-02 Windows: --run-upgrade

**Wykonanie:** człowiek

**Warunki:** Windows, D-STARY zainstalowany `setup.exe`; nowsze wydanie na GitHubie.

1. Otwórz D-STARY z plikiem i drugim oknem tego samego programu; w jednym Aktualizuj.
2. Gdy okna się zamkną, poczekaj na nowe; zajrzyj do `%LOCALAPPDATA%\<id>\<id>-upgrade.log`.

**Wynik:** po pobraniu okna zamykają się same (bez klikania), kopia `<id>-upgrade.exe` z pamięci
podręcznej czeka na koniec obu procesów, uruchamia `setup.exe /S` i potem nową wersję z tymi samymi
plikami; dziennik opisuje kroki; w Ustawienia › Aplikacje nowa wersja, bez dwóch wpisów.
- [ ] mysz
- [ ] dotyk

#### TM-WSP-UPD-03 Aktualizacja ze Start View przy zatrzymanym programie

**Wykonanie:** agent (AppImage w `~/.local/share/start-view/apps/<id>/` katalogu przebiegu, Start View z `--port`; `.deb` i Windows: człowiek)

**Warunki:** Start View; program D-STARY tam, gdzie Start View go aktualizuje: pobrany przez nią
(`~/.local/share/start-view/apps/<id>/`, Windows `%LOCALAPPDATA%\start-view\apps\`), `.deb`
w `/opt/<id>` albo instalator Windows; program nie działa.

1. Otwórz Start View; znajdź kartę programu.
2. Aktualizuj do <wersja> na karcie; poczekaj do końca.
3. Uruchom program z karty; Pomoc › O programie.

**Wynik:** karta pokazuje zainstalowaną wersję i przycisk „Aktualizuj do <wersja>” (podpowiedź:
plik, wielkość, SHA-256); postęp na karcie; po aktualizacji karta pokazuje nową wersję, a program
uruchomiony z karty jest nową wersją. Program z repozytorium albo z PATH: tylko informacja
o nowszym wydaniu.
- [ ] mysz
- [ ] dotyk

## 5. Pomoc › O programie

#### TM-WSP-ABT-01 Okno O programie

**Wykonanie:** agent

1. Pomoc › O programie <Program>, po polsku i po angielsku (Widok › Język).
2. Pełny tekst licencji (LICENSE); Ukryj tekst licencji.
3. Zamknij ✕; otwórz i zamknij Escape; otwórz i kliknij obok okna.
4. To samo w D-GPL (CAD View); to samo bez sieci.

**Wynik:** logo, nazwa, wersja (jak `--version`); opis programu w jednym–dwóch zdaniach w języku
strony; licencja w dwóch zdaniach („Freeware: program można bezpłatnie używać, także komercyjnie,
i przekazywać dalej w niezmienionej postaci. Bez gwarancji; pełny tekst licencji w pliku LICENSE.”),
w D-GPL zdania GPL („Wolne oprogramowanie na licencji GNU GPL w wersji 3: …”) i tekst GPL
zamiast licencji freeware; tekst licencji rozwija się w oknie; „Na GitHubie”: najnowsza wersja
(„masz najnowszą wersję”, „jest nowsza wersja” z Aktualizuj do <wersja>, Strona wydania i „Co nowego
w <wersja>”) w ciągu ok. 5 s, bez sieci „nie udało się sprawdzić”; „Zmiany w <wersja> (od
<poprzednia>)” z krótką listą bez adresów e-mail i bez przesunięć submodułu; okno zamyka ✕,
Escape i kliknięcie obok.
- [ ] mysz
- [ ] dotyk

## 6. Okno

#### TM-WSP-WIN-01 Okno według manifestu

**Wykonanie:** agent

1. Otwórz D-PLIK w oknie 1600 × 1000; przejrzyj wszystkie menu i podmenu.
2. Najedź na ikony paska narzędzi, zakładki listwy i wyszarzone pozycje menu.
3. Otwórz każdą zakładkę listwy; kliknij otwartą; przeciągnij lewą krawędź panelu.
4. Bez pliku (pusty program): to samo.

**Wynik:** od góry: pasek menu (logo, Plik, Edycja gdy program edytuje, Widok, menu programu,
Pomoc, nazwa dokumentu), pasek narzędzi z ikonami w jednej linii, obszar dokumentu, po prawej
listwa z zakładkami (w niej Pomoc) i jeden otwarty panel, na dole pasek stanu
([manifest](manifest-interfejsu.md), rozdział 3); każde polecenie paska narzędzi jest też w menu;
pozycje menu ze skrótem pokazują go po prawej; wyszarzone pozycje i ikony stoją w tym samym
miejscu z powodem w podpowiedzi; podpowiedź ikony to „Nazwa (klawisz)”; menu i ikony nie
pojawiają się ani nie znikają po otwarciu pliku (najwyżej wyszarzone); panel zmienia szerokość.
- [ ] mysz

#### TM-WSP-WIN-02 Wąskie okno i tablet w pionie

**Wykonanie:** agent (okno zmieniane w Playwright; prawdziwy tablet: człowiek)

1. Zwężaj okno od 1600 do ok. 400 px.
2. Okno 820 × 1180 i 768 × 1024 (tablet w pionie); otwórz panel z listwy; dotknij (kliknij)
   dokumentu obok panelu; otwórz Pomoc › O programie i okno ustawień, jeśli program je ma.

**Wynik:** pasek menu i pasek narzędzi nigdy w dwóch wierszach: najpierw skraca się nazwa
dokumentu, potem grupy paska narzędzi przechodzą do » na jego końcu, w końcu pasek menu składa się
do ☰ z podmenu rozwijanymi w miejscu; poniżej 900 px panel otwiera się nad dokumentem, a dotknięcie
dokumentu go chowa (dotknięcie pasków, menu i okien nie); okna mieszczą się na ekranie 768 × 1024
z przyciskami zawsze widocznymi.
- [ ] mysz
- [ ] dotyk

#### TM-WSP-WIN-03 Menu z klawiatury

**Wykonanie:** agent

1. Kliknij w dokument, potem Tab aż do pierwszego menu; Enter.
2. Strzałki ↓ ↑ po pozycjach, → ← między menu; Enter na pozycji; Escape.
3. Przy otwartym menu naciśnij skrót innego polecenia (np. F1); przy zamkniętym to samo.
4. Kliknij w pole tekstowe programu (filtr, szukanie) i naciśnij literę skrótu bez Ctrl.

**Wynik:** menu otwiera się z klawiatury, strzałki przechodzą po pozycjach i między menu (w pasku
złożonym do ☰ tylko ↓ ↑), Enter wykonuje pozycję, Escape i kliknięcie obok zamykają; przy otwartym
menu skróty nie działają (klawisz F jest „zjadany”, przeglądarka nie odświeża strony na F5), po
zamknięciu działają; w polu tekstowym litera trafia do pola, nie do polecenia; Ctrl+W, Ctrl+T,
Ctrl+N nie są skrótami programu.
- [ ] mysz

## 7. Motyw i język

#### TM-WSP-THM-01 Motyw i język zapamiętane

**Wykonanie:** agent (`Session(…, profile=…)`: ten sam profil przeglądarki, dwa starty na różnych portach, jak przy starcie z menu)

1. Pierwszy start w świeżym profilu przeglądarki z systemem w trybie jasnym, potem ciemnym
   (agent: `color_scheme` Playwright) i językiem przeglądarki polskim, potem angielskim.
2. Widok › Motyw › Jasny / Ciemny (i System, gdy program go ma); Widok › Język › English / Polski.
3. Zamknij program i uruchom go ponownie z menu (nowy port) i z tym samym plikiem.

**Wynik:** na początku motyw jak system i język jak przeglądarka; zmiana działa od razu w całym oknie
(menu, panele, okna, pasek stanu; podręcznik w panelu Pomoc w nowym języku); bieżący wybór
zaznaczony ● w menu Widok; ikona motywu nie zamienia słońca w księżyc; po ponownym uruchomieniu
motyw i język są takie jak wybrane, choć port jest inny (serwer trzyma je w `prefs.json` swojego
folderu, View-Shell `server/prefs.ts`; W-03 poprawione). Pozycja Motyw › System **(znany brak)** w
większości programów (brak W-02).
- [ ] mysz
- [ ] dotyk

## 8. Pomoc

#### TM-WSP-HLP-01 F1, podręcznik w panelu Pomoc i skróty

**Wykonanie:** agent

1. F1; potem Pomoc › Podręcznik.
2. Kliknij odnośnik do innego rozdziału; przewiń do rysunku.
3. Widok › Język na drugi; F1.
4. Pomoc › Skróty klawiszowe.

**Wynik:** F1 otwiera panel Pomoc na listwie z podręcznikiem w języku strony (`docs/podrecznik.md`
po polsku, `docs/manual.md` po angielsku); odnośniki przewijają do rozdziału, rysunki się
wczytują i nie przesuwają czytanego miejsca; po zmianie języka panel pokazuje drugi podręcznik;
Skróty klawiszowe pokazują listę skrótów (rozdział podręcznika albo tabela z rejestru), zgodną ze
skrótami w menu.
- [ ] mysz
- [ ] dotyk

#### TM-WSP-HLP-02 Podręcznik PDF

**Wykonanie:** agent (wydanie na GitHubie; druk na papierze: człowiek)

1. Pomoc › Podręcznik PDF **(znany brak)**: sprawdź, czy pozycja jest.
2. Na stronie wydania (`<repo>-release`, Pomoc › O programie › Strona wydania) pobierz PDF-y
   podręcznika (programy, których Makefile ma cel `manual`).
3. Otwórz PDF: okładka, spis treści, odnośniki, zakładki PDF.

**Wynik:** PDF po polsku i po angielsku w wydaniu, z okładką (logo, nazwa, wersja wydania), spisem
treści z numerami stron, numerowanymi rozdziałami, podpisanymi rysunkami, odwołaniami do stron
przy odnośnikach wewnętrznych i zakładkami; wersja na okładce taka jak w Pomoc › O programie.
Pozycji w menu dziś nie ma w żadnym programie (brak W-01).
- [ ]

## 9. Dotyk

#### TM-WSP-TCH-01 Menu i listwa dotknięciem

**Wykonanie:** agent (dotyk emulowany, `has_touch=True`; prawdziwy ekran dotykowy: człowiek)

1. Dotknięciem: otwórz każde menu i wykonaj pozycję z podmenu; otwórz i zamknij zakładki listwy;
   wybór w pasku stanu.
2. Zmierz cele (agent: `bounding_box()` przycisków `.menubar`, `.toolbar .tool`, `.rail-tab`,
   pozycji menu, `.status-choice`); sprawdź `matchMedia("(pointer: coarse)")`.
3. Przesuń palcem po otwartym menu, nie podnosząc go z pierwszej pozycji.

**Wynik:** każde polecenie da się wykonać samym dotykiem (reguła 1 manifestu); przy grubym
wskaźniku cele mają co najmniej 44 px wysokości (przyciski pasków i listwy także szerokości),
z odstępem, który chroni przed trafieniem w sąsiada; menu nie przełącza się przesunięciem palca;
po dotknięciu nie zostaje „przyklejony” wygląd najechania.
- [ ] dotyk (emulowany)
- [ ] dotyk (prawdziwy ekran)

#### TM-WSP-TCH-02 Przytrzymanie pokazuje podpowiedź

**Wykonanie:** agent (dotyk emulowany przez CDP `Input.dispatchTouchEvent`; prawdziwy ekran: człowiek)

1. Przytrzymaj palec ok. 1 s na ikonie paska narzędzi, na zakładce listwy, na pozycji menu
   i na wyszarzonej pozycji; podnieś palec.
2. Po podpowiedzi krótko dotknij gdzie indziej.

**Wynik:** po ok. 0,5 s podpowiedź „Nazwa (klawisz)” (przy wyszarzonej z powodem); podniesienie palca
po podpowiedzi nie wykonuje polecenia; kolejne dotknięcie chowa podpowiedź.
- [ ] dotyk (emulowany)
- [ ] dotyk (prawdziwy ekran)

#### TM-WSP-TCH-03 Szczypnięcie i przesuwanie na płótnie

**Wykonanie:** agent (dwa palce emulowane przez CDP; prawdziwy ekran: człowiek)

**Warunki:** program z płótnem (obraz, rysunek, wykres, przebiegi); w programie bez płótna
NIE DOTYCZY.

1. Dwa palce: rozsuń i zsuń; przesuń oba.
2. Jeden palec z narzędziem zaznaczania lub dłoni; podwójne dotknięcie; przytrzymanie.
3. Szczypnięcie poza płótnem (panel, pasek).

**Wynik:** dwa palce przybliżają i przesuwają przy każdym narzędziu, a rozpoczęty ruch narzędzia
przerywają bez skutku; jeden palec działa jak włączone narzędzie; podwójne dotknięcie jak dwuklik;
przytrzymanie jak prawy klik (gdy program ma menu podręczne); poza płótnem strona przewija się
i przybliża zwyczajnie.
- [ ] dotyk (emulowany)
- [ ] dotyk (prawdziwy ekran)

## 10. Zerwane połączenie

#### TM-WSP-ERR-01 Program zabity przy otwartej stronie

**Wykonanie:** agent (`s.kill()`: tylko własny proces, po PID)

1. Otwórz D-PLIK; zabij proces programu (`kill -9 <PID>`, Windows: Menedżer zadań).
2. Poczekaj 5 s; spróbuj polecenia z menu (otwórz plik, panel, O programie).
3. Uruchom program ponownie.

**Wynik:** strona mówi wyraźnie, że program (jego usługa) nie działa i że trzeba go uruchomić
ponownie, zamiast wyglądać na działającą albo pokazywać puste panele: najpóźniej po 2–3 s na górze
strony czerwony pasek „Serwer programu przestał działać: uruchom go ponownie z menu albo ze Start
View.” / „The program's server has stopped: start it again from the menu or Start View.”
(View-Shell `shell/ServerGone.tsx`, W-04 poprawione; Start View i Flow View mówią w nim własnymi
słowami; własne komunikaty mają nadal SELforge (zasłona „Łączę ponownie…” z kopiami niezapisanych
zmian), CIQ View (okno z poleceniem uruchomienia serwera) i PC View (usługa: „utracono połączenie
z serwerem, ponawiam…” w pasku stanu)). Gdy program wróci pod tym samym adresem (ten sam
port, uśpiony i obudzony komputer), pasek znika sam; inny przebieg serwera, gdy strumień podaje
`boot`, daje przycisk Wczytaj ponownie. Nowy start otwiera się normalnie.
- [ ] mysz

---

## Braki funkcjonalne

Sprawdzone w kodzie View-Shell i programów (stan 2026-12-11); każdy do potwierdzenia przypadkiem
z kolumny TM.

| nr | brak | dlaczego ważne | źródło sprawdzenia | TM |
|---|---|---|---|---|
| W-01 | Brak pozycji Pomoc › Podręcznik PDF: PDF-y podręcznika są tylko plikami wydania (`tools/mk_release.sh`, krok 3b) | podręcznik do druku i do czytania bez programu trzeba szukać na GitHubie | polecenia `help.*` w `src/client` programów: tylko `help.manual`, `help.keys`, `help.about` i własne programu (SELforge, Flow View) | TM-WSP-HLP-02 |
| W-02 | Motyw tylko Jasny i Ciemny; „jak system” jest wartością początkową, nie wyborem (wyjątek: SELect) | kto raz wybrał motyw, nie wróci do zmiany z systemem (tryb nocny) | FITS View `src/client/App.tsx` (`type Theme = "dark" \| "light"`, `prefers-color-scheme` tylko jako wartość domyślna); manifest rozdz. 12 nie wymienia „System” | TM-WSP-THM-01 |
| W-03 | ~~Motyw, język i inne wybory strony są w localStorage źródła `http://127.0.0.1:<port>`, a port jest losowany przy każdym starcie (`--port 0`): po ponownym uruchomieniu z menu wybór może przepaść~~ **Poprawione:** wybory strony trzyma serwer programu w pliku `prefs.json` jego folderu (View-Shell `server/prefs.ts`, `GET`/`PUT /api/prefs`, za strażą programu); strona przed narysowaniem wpisuje je do localStorage i odsyła każdą zmianę (`shell/prefs.ts`, `loadPrefs`); przy pierwszym starcie z tym przenosi dawne wybory przeglądarki | podstawowe oczekiwanie: program pamięta ustawienia | `server/prefs.ts`, `shell/prefs.ts`; programy: `registerPrefs` w `src/server`, `loadPrefs` w `src/client/main.tsx` | TM-WSP-THM-01 |
| W-04 | ~~Brak wspólnego komunikatu „usługa nie działa” po zerwaniu połączenia: strona trzyma `EventSource("/api/alive")`, ale nie reaguje na jego błąd~~ **Poprawione:** `shell/ServerGone.tsx`: `connectAlive` otwiera `/api/alive` zamiast `new EventSource` i pilnuje go, `<ServerGone>` mówi na górze strony (po polsku i po angielsku), że serwer przestał działać i trzeba uruchomić program ponownie; gdy serwer wróci pod tym samym adresem (uśpiony komputer), komunikat znika sam; inny przebieg serwera (zdarzenie `boot`) – przycisk Wczytaj ponownie | po awarii albo zabiciu procesu strona wygląda na działającą, polecenia giną po cichu | `shell/ServerGone.tsx`; programy: `connectAlive` i `<ServerGone>` w `src/client` | TM-WSP-ERR-01 |
| W-05 | Ochrona API niejednolita: Start View, CAN View, CAM View, Flow View (`?k=`) i SELforge (`?t=`) wymagają klucza, pozostałe programy tylko sprawdzają Host, Origin i Sec-Fetch-Site | na komputerze wielu użytkowników inny użytkownik może wołać API programu na 127.0.0.1 (pliki z wiersza poleceń, aktualizacja) | `src/server/siteGuard.ts` programów („a client that is not a browser … what a program of this computer could do anyway”); `View-Launcher/src/server/guard.ts` uzasadnia klucz właśnie tym | TM-WSP-SEC-01 |
| W-06 | Brak klawisza przejścia do paska menu (F10); do menu dochodzi się tylko Tab | praca samą klawiaturą (manifest zakazuje akceleratorów Alt, innego wejścia nie podaje) | `shell/MenuBar.tsx` (`onKey` działa tylko przy otwartym menu) | TM-WSP-WIN-03 |
| W-07 | ~~`siteGuard.ts` i `awake.ts` są kopią w każdym programie, nie częścią View-Shell~~ **Poprawione:** są w View-Shell `server/` (wersja SELect, z trasą `/*`), programy importują je z `src/view-shell/server/` | poprawka ochrony albo końca pracy trafia teraz do jednego repozytorium | `server/siteGuard.ts`, `server/awake.ts` | TM-WSP-SEC-01, TM-WSP-START-03 |
