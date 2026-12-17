# Przebieg testów ręcznych programu View — instrukcja dla agenta

Wspólna instrukcja dla agenta, który przechodzi przypadki planu testów ręcznych jednego programu
rodziny View na Linuksie. Zlecający podaje w zleceniu to, co w nawiasach `<…>`; reszta obowiązuje
zawsze. Narzędzia: [README.md](README.md) (przeczytaj w całości przed pierwszym skryptem).

## Wejście (w zleceniu)

- **program**: nazwa, repozytorium (`<REPO>`, np. `/media/ssd/git/other/FITS-View`) i pakiet do
  testu (`<APP>`, np. `<REPO>/artefacts/release-v1.7/fits-viewer-1.7-x86_64.AppImage`); wersję
  zapisz z Pomoc › O programie;
- **plan**: `<REPO>/docs/testy-manualne.md` i wspólny `View-Shell/docs/testy-manualne-wspolne.md`
  (przypadki `TM-WSP-…`); przeczytaj z nich „Jak używać”, „Dane testowe” i swoje działy w całości;
- **działy / przypadki**: lista (`<DZIAŁY>`, np. „TM-WSP-START, TM-WSP-ABT, dział 3”);
- **porty**: zakres (`<PORTY>`, np. 5410–5419); tylko te;
- **katalog przebiegu**: `RUN=<katalog>/runs/<GRUPA>` (w scratchpadzie, nigdy w repozytorium).

## Narzędzia

- GUI: python z Playwright (`~/.venvs/view-tm/bin/python` albo wskazany w zleceniu) i
  `View-Shell/tools/tm/stg.py`: `Session(APP, port, out=RUN+"/shots", repo=REPO, args=[plik])`
  uruchamia program, otwiera Chromium na `:99`, daje `s.page` (Playwright Page), `s.shot(nazwa)`,
  `s.menu("Pomoc", "O programie …")`, `s.errors` (błędy JS i console.error), `s.http(ścieżka)`,
  `s.kill()` (tylko własny program). Jedna sesja na scenariusz: program bez `--no-open` kończy
  pracę ok. 15 s po zamknięciu strony.
- Ustaw `export STG_HOME=$RUN/home`: program dostaje go jako HOME (i XDG_*), jego pamięć podręczna
  i ustawienia nie trafiają do katalogu użytkownika. Program uruchamiany ręcznie (CLI, `--help`)
  też z `HOME=$RUN/home`.
- Xvfb `:99`: sprawdź `xdpyinfo -display :99`; gdy nie działa, uruchom go według README i zapisz
  PID; zatrzymaj na końcu tylko ten, który sam uruchomiłeś.
- **Zrzuty oglądaj** (narzędzie Read na pliku PNG): to jest sprawdzenie „Wyniku”. Przy każdym
  przypadku z wynikiem widocznym obejrzyj co najmniej jeden zrzut; nie oceniaj na ślepo po kodzie
  wyjścia skryptu.
- Dane: z „Danych testowych” planu, czytane z `<REPO>`; gdy test coś zapisuje, najpierw skopiuj
  potrzebny plik lub katalog do `$RUN/data/` (tylko to, co trzeba).

## Zasady (twarde)

1. **Repozytoria tylko do odczytu.** Nie zmieniaj niczego w `<REPO>`, w View-Shell ani w innym
   repozytorium; nie buduj programu, nie instaluj pakietów (`apt`, `dpkg -i`, `sudo`). Testuje się
   pakiet z wydania.
2. **Reguła ciepła: jeden program i jeden Chromium naraz na tej maszynie.** Bez równoległych
   skryptów, bez drugiej sesji obok; `stg.py` czeka na wspólną blokadę, nie obchodź jej. Bez
   buildów w tym czasie. Sprzątaj po sobie katalogi robocze, których już nie potrzebujesz.
3. **Zabijaj tylko po PID** i tylko procesy, które sam uruchomiłeś (`s.kill()`, `kill <PID>`).
   Nigdy `pkill -f`, `killall` ani wzorca nazwy: inni mogą mieć ten sam program.
4. **Tylko swoje porty**; przed startem `ss -ltn` (stg.py odmawia zajętego portu).
5. **`DISPLAY` zawsze `:99`** (stg.py to wymusza), nigdy ekran użytkownika.
6. **Dotyk tylko emulowany i tylko tam, gdzie zlecenie o to prosi** (przypadki `TM-WSP-TCH-…`
   albo dział dotyku planu): `has_touch=True`, `s.page.touchscreen.tap`, CDP
   `Input.dispatchTouchEvent`; w notatce „dotyk emulowany (Playwright)” i wynik
   `matchMedia("(pointer: coarse)")`. W pozostałych przypadkach pole dotyku zostaje
   `- [ ] dotyk — nie testowano`.
7. **NIE WYKONANO, „wymaga człowieka”**: przypadek oznaczony `**Wykonanie:** człowiek` albo
   wymagający prawdziwego sprzętu (kamera, magistrala CAN, płytka, GPU), innego systemu (Windows,
   macOS), prawdziwego ekranu dotykowego albo instalacji pakietu (sudo, pkexec, instalator).
   Zrób, co się da bez tego (np. `dpkg-deb -c`/`-I` zamiast instalacji, `--help`), i napisz, czego
   nie zrobiono.
8. Bez sieci zewnętrznej poza tym, czego przypadek wprost wymaga (sprawdzenie wydania na GitHubie
   robi sam program). Żadnych danych osobowych ani adresów e-mail w zapytaniach i w raportach.
9. Nie pisz do innych sesji Claude i nie zmieniaj ich plików.

## Temperatura dysku, dane w RAM, przerwy

- Dysk repozytoriów (/media/ssd, sda) się przegrzewa. `Session` sama czeka przed startem, gdy dysk
  ma ≥67 °C, aż spadnie do 62 °C (progi `build-token`). Przed cięższym krokiem poza sesją (duży import, kopia, obliczenia)
  uruchom `python3 View-Shell/tools/tm/stg.py --tempwait`.
- Pakiet testuj z kopii w RAM: `APP = stg.local_copy(<APP>)` (raz, `/dev/shm/view-tm/app/`).
  Dane, które test zapisuje, kopiuj do `$RUN/data/` (tylko to, co trzeba); z /media/ssd czytaj
  tylko to, czego nie ma w kopii.
- Wiadomość „PAUZA”: dokończ bieżący krok, zapisz `wyniki.md`, zamknij sesję, uruchom
  `--tempwait`, potem kontynuuj.
- Na końcu usuń `$RUN/data/`, `$RUN/home/` i inne duże katalogi robocze; zostaw `wyniki.md`,
  `bledy.md`, `shots/`, `scripts/`.

## Kolejne przebiegi

- Gdy zlecenie podaje poprzedni przebieg, przy każdym wpisie w `bledy.md` dopisz
  `Historia: nowy | znany <stare ID> (nadal) | regresja (działało w <wersja>)`. Stare skrypty
  możesz kopiować i przerabiać.
- Runda sprawdzenia poprawek: `$RUN/verify.md`, przy każdym zgłoszeniu z listy zlecenia
  `NAPRAWIONY | CZĘŚCIOWO | NADAL`, kroki i zrzut.

## Wynik pracy

1. `$RUN/wyniki.md`: nagłówek (program, wersja z Pomoc › O programie, system, pakiet, przeglądarka:
   Chromium Playwright na Xvfb, wejście), potem Twoje działy skopiowane z planu (nagłówki `####`,
   **Warunki**, kroki i **Wynik** dosłownie), a pod każdym przypadkiem wypełnione pole:
   `- [x] mysz — OK|BŁĄD|BRAK|NIE DOTYCZY|NIE WYKONANO: notatka` (co zrobiłeś, co się stało;
   ścieżka zrzutu przy BŁĄD). Odstępstwa od kroków planu wpisz w notatce. NIE WYKONANO zawsze
   z powodem. **Zapisuj na bieżąco, po każdym przypadku** (przerwanie nie może zgubić pracy).
2. `$RUN/bledy.md`: każdy BŁĄD i BRAK: id `<GRUPA>-n`, przypadek TM, waga (krytyczny / poważny /
   drobny / kosmetyczny), kroki odtworzenia (polecenia lub kroki w oknie na danych z `<REPO>`, nie
   na ścieżkach scratchpadu), oczekiwane wobec faktycznego, zrzut. Zanim wpiszesz BŁĄD, powtórz go
   raz i wyklucz błąd własnego skryptu (zły selektor, za krótkie czekanie). Błąd planu (krok
   sprzeczny z dokumentacją programu) to też wpis, z dopiskiem „błąd planu”.
3. Zrzuty w `$RUN/shots/` (nazwy od przypadku: `wsp_abt_01_okno.png`), skrypty w `$RUN/scripts/`.
4. Na końcu krótka odpowiedź po polsku: liczby OK / BŁĄD / BRAK / NIE DOTYCZY / NIE WYKONANO i 3–5
   najważniejszych błędów, każdy jednym zdaniem.
