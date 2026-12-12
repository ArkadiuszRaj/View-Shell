# Menu, paski narzędzi i strefy okna — manifest

Jak wygląda okno każdego programu rodziny i gdzie trafia każda kontrolka: CAD View, PDF View,
Part View, Photo View, CIQ View, FITS View, GED View, MORSE Editor, SELforge, SELscope, SELect,
SELtrace, PC View, Flow View, HAPLA Home i sama Start View. Dokument mieszka w Start View, bo to jedyne repozytorium,
które zna wszystkie pozostałe; programy odsyłają tutaj ze swoich podręczników i README.

**Manifest to wytyczne, nie przepis.** Zasady (rozdział [2](#2-zasada): każde polecenie w menu,
paski w jednej linii, dotyk) obowiązują wszędzie; tabela programów (rozdział
[13](#13-mapa-dla-każdego-programu)) mówi, od czego zacząć. Program dokłada menu, grupy paska
narzędzi i panele, których potrzebuje (Narzędzia w PDF View, Analiza w CIQ View), a tabela
nadąża za tym, co powstało.

Wersja 2 (21 listopada 2026), uzupełniona 24 listopada 2026 (2.1: ustawienia dokumentu w oknie
z zakładkami, warstwy i rodzaje obiektów, zestawy kolorów, filtr listy, Ostatnie, podmenu obok
wiersza; rozdziały [5](#5-pasek-menu), [8](#8-listwa-i-panele), [9](#9-panel-widok-parametry-wyświetlania)
i [16](#16-okno-ustawień-dokumentu)). Wersja 1 (w GED View, `docs/belka.md`, do listopada 2026) miała
jedną linię belki z jednym menu **Plik ▾**; wersja 2 przechodzi na **pasek menu** i **pasek
narzędzi z ikonami**, jak w KiCadzie, Altium, OrCAD, IDE i programach biurowych, i od początku
zakłada, że programem steruje się **także palcem** (tablet, ekran dotykowy laptopa). Co się
zmieniło: [rozdział 1](#1-dlaczego-wersja-2).

- [1. Dlaczego wersja 2](#1-dlaczego-wersja-2)
- [2. Zasada](#2-zasada)
- [3. Strefy](#3-strefy)
- [4. Polecenie: jedna definicja](#4-polecenie-jedna-definicja)
- [5. Pasek menu](#5-pasek-menu)
- [6. Pasek narzędzi](#6-pasek-narzędzi)
- [7. Paleta i wiersz narzędzia](#7-paleta-i-wiersz-narzędzia)
- [8. Listwa i panele](#8-listwa-i-panele)
- [9. Panel Widok (parametry wyświetlania)](#9-panel-widok-parametry-wyświetlania)
- [10. Pasek stanu i konsola](#10-pasek-stanu-i-konsola)
- [11. Dotyk](#11-dotyk)
- [12. Klawiatura, motyw, tłumaczenia](#12-klawiatura-motyw-tłumaczenia)
- [13. Mapa dla każdego programu](#13-mapa-dla-każdego-programu)
- [14. Wspólny kod](#14-wspólny-kod)
- [15. Lista kontrolna](#15-lista-kontrolna)
- [16. Okno ustawień dokumentu](#16-okno-ustawień-dokumentu)

## 1. Dlaczego wersja 2

Wersja 1 uporządkowała belki przeglądarek: każda kontrolka dostała jedno miejsce według roli,
belka przestała zawijać i doskakiwać, parametry wyświetlania poszły do panelu **Widok**, wybory
kontekstu do paska stanu. To zostaje w całości.

Nie wytrzymało jedno: **jedno menu pliku i kilka ikon w belce**. Przeglądarka ma kilkanaście
poleceń i to jej wystarcza. Edytory mają ich znacznie więcej (SELtrace ok. 110, SELforge,
MORSE Editor, SELect po kilkadziesiąt) i wtedy jedno menu ▾ jest za długie, polecenia lądują
w skrótach, których nie widać, a palcem nie da się ich wywołać wcale. Użytkownicy znają też
z innych programów, gdzie czego szukać: Plik, Edycja, Widok, …, Pomoc.

Zmiany względem wersji 1:

| wersja 1 | wersja 2 |
|----------|----------|
| belka: logo, **Plik ▾**, ikony nawigacji, segment, nazwa, ⋯ | **pasek menu**: logo, Plik, Edycja, Widok, menu programu, Pomoc, nazwa dokumentu |
| ikony nawigacji w belce, inne akcje tylko w menu | **pasek narzędzi** pod paskiem menu: ikony najczęstszych poleceń (plik, cofnij, nawigacja, segment, polecenia programu) |
| ⋯ z motywem, językiem, pomocą | motyw i język w **Widok**, podręcznik, skróty i o programie w **Pomoc**; ⋯ znika |
| „żadnych przycisków zapisu w belce” | Zapisz, Cofnij, Ponów są ikonami paska narzędzi jak w każdym edytorze |
| klawisz w podpowiedzi | klawisz w podpowiedzi **i** w menu; podpowiedź także po przytrzymaniu palcem |
| dotyk nieopisany | rozdział [11](#11-dotyk): cele 44 px, gesty, nic tylko pod najechaniem myszą |

## 2. Zasada

**Każda kontrolka ma jedno miejsce wynikające z jej roli. Każde polecenie jest w menu; pasek
narzędzi, paleta, skrót i menu podręczne są drogami na skróty do tego samego polecenia.**

| rola | przykład | miejsce |
|------|----------|---------|
| akcja na dokumencie | nowy, otwórz, zapisz, import, eksport, drukuj | menu **Plik**; najczęstsze także ikona w pasku narzędzi |
| edycja | cofnij, ponów, wytnij, kopiuj, wklej, usuń, zaznacz wszystko, znajdź | menu **Edycja**; cofnij i ponów także ikony |
| polecenie programu | umieść symbol, trasuj, DRC, build, krok, nadaj adnotacje | menu programu (Umieść, Trasowanie, Projekt, Analiza, Debug…); częste także ikona |
| nawigacja po widoku | całość, powiększ, pomniejsz, 1:1, obrót, wstecz / dalej | menu **Widok** i grupa ikon w pasku narzędzi |
| tryb dokumentu | Wykres / Promienisty, Model / Layout, Płytka / Schemat / 3D | segment w pasku narzędzi; w menu **Widok** jako pozycje ● |
| parametr wyświetlania | pokolenia, siatka, mapa kolorów, od spodu, szkielet | panel **Widok**; częste także w menu **Widok** jako ✓ |
| tryb pracy (narzędzie) | zaznacz, dłoń, pomiar, przewód, ścieżka, maluj | **paleta** po lewej (gdy narzędzi jest kilka) i menu programu |
| opcje narzędzia | kolor, grubość, warstwa, szerokość ścieżki, odsuwanie | **wiersz narzędzia** pod paskiem narzędzi |
| panel | Właściwości, Warstwy, Osoby, Info, Nagłówek | zakładka na **listwie**; w menu **Widok › Panele** |
| akcja w panelu | csv, filtr, wszystkie / żadna, edytuj | **nagłówek panelu** |
| odczyt, wybór kontekstu | współrzędne, zoom, arkusz, HDU, strona, warstwa aktywna | **pasek stanu**, klikalny |
| ustawienie dokumentu | stos warstw, klasy sieci, reguły, warianty, cel kompilacji | **okno ustawień z zakładkami** (Projekt › Ustawienia…, rozdział [16](#16-okno-ustawień-dokumentu)), nie okno parametrów polecenia |
| ustawienie programu | motyw, język, wielkość tekstu | menu **Widok** (i okno Ustawienia, gdy ustawień jest więcej) |
| pomoc | podręcznik (F1), skróty, o programie, wersja | menu **Pomoc**; podręcznik w panelu Pomoc na listwie |

Reguły twarde:

1. **Menu jest kompletne.** Nie ma polecenia dostępnego tylko klawiszem, tylko ikoną, tylko
   przez prawy klik ani tylko gestem. Kto nie ma klawiatury ani myszy, dojdzie do wszystkiego
   menu i palcem.
2. **Pasek menu i pasek narzędzi mają po jednej linii i nigdy nie zawijają.** Gdy brakuje
   miejsca, najpierw skraca się nazwa dokumentu, potem grupy paska narzędzi od prawej
   przechodzą do menu **»** na jego końcu, a na samym końcu pasek menu składa się do **☰**
   (rozdział [5](#5-pasek-menu)). Nic nie znika bez śladu, nic nie zjeżdża do drugiego wiersza.
3. **Nic nie pojawia się ani nie znika w zależności od stanu dokumentu**: menu, pozycje menu
   i ikony stoją zawsze w tym samym miejscu, najwyżej wyszarzone, z powodem w podpowiedzi
   („Wymaga otwartej płytki”). Pojawiać się i znikać może tylko wiersz narzędzia i tylko
   całym wierszem.
4. **W paskach nie ma selectów, pól tekstowych, chipów ani liczników.** Lista wyboru to
   parametr (panel, pasek stanu, wiersz narzędzia); pole szukania otwiera się w wierszu
   narzędzia (Ctrl+F albo ikona lupy). W pasku narzędzi zostaje najwyżej jeden segment trybu
   dokumentu, dwa do czterech przycisków.
5. **Dotyk jest pełnoprawny.** Każdy element da się trafić palcem, każda informacja jest
   dostępna bez najechania myszą (rozdział [11](#11-dotyk)).

## 3. Strefy

```
┌ pasek menu ──────────────────────────────────────────────────────────────────────┐
│ logo  Plik  Edycja  Widok  Umieść  Trasowanie  Projekt  Pomoc      płytka.sel …  │
├ pasek narzędzi ──────────────────────────────────────────────────────────────────┤
│ 🗋 📂 💾 │ ↶ ↷ │ + − ⛶ │ [Płytka|Schemat|3D] │ ⚡ ✓ ⇄ │ 🔍                     » │
├ wiersz narzędzia (tylko gdy włączone narzędzie ma opcje) ────────────────────────┤
│ Trasuj: warstwa F.Cu ▾  szerokość 0,30 ▾  odsuwaj ✓                            ✕ │
├───┬──────────────────────────────────────────────┬─────────────────┬─────────────┤
│ p │                                              │ panel           │ listwa      │
│ a │                                              │ ┌ nagłówek ───┐ │ ○ Właściw.  │
│ l │            obszar dokumentu                  │ └─────────────┘ │ ○ Warstwy   │
│ e │                                              │ treść panelu    │ ○ EMC   12  │
│ t │                                              │                 │ ● Widok     │
│ a │                                              │                 │   Pomoc     │
├───┴──────────────────────────────────────────────┴─────────────────┴─────────────┤
│ konsola (tylko programy z linią poleceń / terminalem)                            │
├──────────────────────────────────────────────────────────────────────────────────┤
│ Arkusz /zasilanie/ ▴   F.Cu ▴   U103 · TJA1051   x 98,80  y −85,40          autor │
└──────────────────────────────────────────────────────────────────────────────────┘
```

Strefy, każda o stałej roli:

- **pasek menu** (góra): wszystkie polecenia, pogrupowane; nazwa dokumentu
- **pasek narzędzi** (pod nim): ikony najczęstszych poleceń, zawsze te same
- **wiersz narzędzia**: opcje włączonego narzędzia i pole szukania, tylko gdy są
- **paleta** (lewa krawędź obszaru dokumentu, pionowo): narzędzia wykluczające się
- **obszar dokumentu**; w widoku dwóch dokumentów obok siebie każdy ma swoją paletę
- **panel z listwą** (prawa krawędź): jeden panel otwarty, listwa zawsze widoczna
- **konsola** (nad paskiem stanu, opcjonalna): linia poleceń SELtrace, terminal SELforge,
  konsola gdb SELscope; jej wysokość zmienia uchwyt, a schowanie jest w **Widok › Panele**
- **pasek stanu** (dół): odczyty i klikalne wybory kontekstu

Ekran startowy (bez dokumentu) ma pasek menu (Plik z ostatnimi, Widok, Pomoc), bez paska
narzędzi, a w treści listę ostatnich dokumentów, jak dziś w GED View i SELforge.

## 4. Polecenie: jedna definicja

Menu, pasek narzędzi, paleta, menu podręczne, skróty i paleta poleceń (Ctrl+K, gdy program ją
ma) czytają **ten sam rejestr poleceń**. Polecenie to jeden obiekt:

```ts
interface Command {
  id: string;            // "file.save", "board.route"
  menu: string;          // "File/Save", ścieżka w pasku menu; "Edit/Align/Left" to podmenu
  label?: string;        // gdy inna niż ostatni człon ścieżki
  icon?: string;         // tylko polecenia z ikoną w pasku narzędzi lub palecie
  shortcut?: string;     // "Ctrl+S", "W"
  group?: string;        // kreska w menu między grupami
  enabled?: () => boolean | string; // string: powód wyszarzenia, pokazywany w podpowiedzi
  checked?: () => boolean;          // ✓ albo ● (radio, gdy ma `radio`)
  radio?: string;
  dialog?: boolean;      // „…” na końcu: polecenie pyta o coś przed wykonaniem
  run: (args?) => void;
}
```

Z tego wynika:

- pozycja menu, ikona i skrót nie mogą się rozjechać (inna nazwa, inny klawisz, jedno działa,
  drugie wyszarzone);
- tłumaczenie robi się raz, po `id` (rozdział [12](#12-klawiatura-motyw-tłumaczenia));
- test może sprawdzić regułę 1: każde polecenie z ikoną albo skrótem ma ścieżkę menu.

SELtrace ma ten rejestr w rdzeniu (`commands.list`: id, ścieżka menu, skrót, opis, parametry)
i strona buduje z niego menu i okna parametrów; programy bez rdzenia trzymają rejestr w jednym
pliku `commands.ts`.

## 5. Pasek menu

Od lewej:

1. **Logo**, znak i nazwa; na wąskim ekranie sam znak.
2. **Menu**, w tej kolejności:
   - **Plik**: nowy, otwórz, ostatnie ▸, zapisz, zapisz jako…, import ▸, eksport ▸, drukuj…,
     zamknij. W GED View może się nazywać **Katalog**, w SELect **Projekt**: nazwa po tym,
     czym jest dokument, miejsce to samo.
   - **Edycja**: cofnij, ponów, wytnij, kopiuj, wklej, usuń, zaznacz wszystko, znajdź (Ctrl+F),
     i polecenia na zaznaczeniu. Przeglądarka bez edycji ma tu tylko kopiuj i znajdź; gdy nie
     ma nawet tego, menu nie ma.
   - **Widok**: nawigacja (całość, powiększ, pomniejsz…), tryb dokumentu (● Płytka ● Schemat),
     częste parametry wyświetlania (✓ siatka, ✓ od spodu), **Panele ▸** (każda zakładka
     listwy, wiersz narzędzia, konsola), **Motyw ▸**, **Język ▸**, pełny ekran.
   - **menu programu**, po kilka: SELtrace Umieść, Trasowanie, Projekt, Analiza, Symulacja,
     Części, Biblioteka, Narzędzia; SELforge Projekt, Build, Debug; SELscope Sesja, Wykonanie.
     Najwyżej ok. dziesięciu menu w pasku; więcej znaczy, że któreś trzeba połączyć.
   - **Pomoc**: podręcznik (F1, otwiera panel Pomoc), skróty klawiszowe, **O programie…**
     (niżej).
3. **Nazwa dokumentu**: po prawej, `flex: 1`, wyszarzona, ucięta wielokropkiem, pełna ścieżka
   w podpowiedzi; znak ● przy niezapisanych zmianach. Oddaje miejsce jako pierwsza.

**Pomoc › O programie** to jedno okno całej rodziny, `shell/About.tsx` z View-Shell (program
go nie przerabia, daje tylko `docs/about.json`), po polsku i angielsku, w tej kolejności:

1. **program**: logo, nazwa i wersja (wersja z `git describe` przy budowaniu, jak nazwy paczek:
   `1.7`, `1.7+3.gabc1234`);
2. **czym jest**: jedno, dwa zdania opisu;
3. **licencja**: dwa zdania, te same w każdym programie (freeware rodziny, `LICENSE.txt`
   View-Shell), i link rozwijający w oknie pełny tekst;
4. **wersja na GitHubie**: najnowsze wydanie z `<repozytorium>-release`, pytane tak samo jak
   przez aktualizację (`upgrade/`, ta sama pamięć ETag); gdy jest nowsze, przycisk aktualizacji
   programu (paczka pobierana, sprawdzana SHA-256 i instalowana w okienku aktualizacji) i krótka
   lista jego zmian z notatek wydania („Zmiany / Changes”); bez sieci „nie udało się sprawdzić”;
5. **co się zmieniło** w tej wersji od poprzedniego tagu: krótka lista z tematów commitów
   (pierwsza fraza, do ok. 100 znaków, bez scaleń, podbić wersji, literówek, zrzutów, samego CI
   i adresów e-mail), zapisana przy budowaniu, bo paczka nie ma gita.

Dane z jednego zapytania `GET /api/about` (`about/server/about.ts`). To, co tylko jeden program
pokazuje (diagnostyka: czasy, wersje bibliotek), idzie pod licencję (`children`). Okno zamyka
się jak okna z rozdziału [16](#16-okno-ustawień-dokumentu): ✕, Escape, klik obok; na wąskim
ekranie zajmuje prawie całą szerokość, a jego treść przewija się w nim.

Menu, które dotyczy tylko jednego z dwóch dokumentów (Trasowanie tylko płytki), **stoi
zawsze**; jego pozycje są wyszarzone, gdy ten dokument nie jest aktywny. Dwa edytory w jednym
oknie mogą też dzielić menu nagłówkami grup („Schemat”, „Płytka”).

**Zawartość menu.** Pozycja to wiersz: ✓ albo ● (gdy przełącza), podpis, „…” gdy otwiera okno,
po prawej skrót, ▸ gdy ma podmenu. Grupy oddzielone kreską, lista z nagłówkiem (Ostatnie).
Podmenu najwyżej jednego poziomu; więcej to znak, że potrzebne jest okno. Menu wyższe niż okno
przewija się w sobie.

**Podmenu stoi obok wiersza**, w `position: fixed`, ustawiane po otwarciu względem wiersza:
w prawo, a gdy nie ma miejsca, w lewo; w pionie przesunięte tak, żeby mieściło się w oknie.
Nie może być dzieckiem przewijanego pudełka menu z `position: absolute`, bo `overflow: auto`
menu je utnie i podmenu (Motyw ▸, Język ▸) wygląda, jakby nic nie robiło. Test e2e klika
każde podmenu i sprawdza, że jego pozycje są widoczne i działają.

**Ostatnie ▸** (Plik): do dziesięciu dokumentów, najnowszy na górze, podpis to skrócona
ścieżka (pełna w podpowiedzi), na dole „Wyczyść listę”; pusta lista ma jedną wyszarzoną
pozycję „(brak)”. Dokument, którego nie udało się otworzyć, wypada z listy z komunikatem.
Lista jest pamiętana (`stored("recent")`) i ta sama na ekranie powitalnym.

**Zachowanie.** Klik albo dotknięcie otwiera menu; kolejne dotknięcie tego samego zamyka.
Gdy jedno menu jest otwarte, najechanie myszą na sąsiednie przełącza (tylko mysz, nie dotyk).
Escape i klik obok zamykają; strzałki chodzą po pozycjach, ← → po menu, Enter wykonuje.
Podmenu otwiera się kliknięciem lub dotknięciem; myszą także po krótkim najechaniu. Elementy
menu to `<button>` (i `<a download>`), z `role="menubar"`, `role="menu"`, `role="menuitem"`,
`menuitemcheckbox`, `menuitemradio` i `aria-expanded`.

**Wąskie okno.** Poniżej szerokości, w której mieści się logo, wszystkie menu i ok. 160 px
nazwy, pasek menu składa się do **☰** (te same menu jedno pod drugim; podmenu rozwijają się
w miejscu, nie obok) i nazwy dokumentu. Próg liczy program, nie stała w CSS: mierzy się
szerokość menu po przetłumaczeniu.

**Menu podręczne** (prawy klik, przytrzymanie palcem): polecenia na tym, co pod kursorem lub
palcem, w tej samej postaci co menu i z tych samych poleceń; wszystko, co jest w menu
podręcznym, jest też w menu Edycja albo w menu programu.

## 6. Pasek narzędzi

Jeden wiersz pod paskiem menu, widoczny zawsze, gdy dokument jest otwarty, zawsze z tymi
samymi przyciskami. Każdy przycisk to polecenie z menu: ta sama ikona i ten sam stan
(wyszarzony, wciśnięty) co pozycja menu.

Kolejność grup, od lewej, każda oddzielona kreską:

1. **plik**: nowy, otwórz, zapisz (zapisz akcentowy, gdy są niezapisane zmiany — jedyny
   akcent w pasku)
2. **edycja**: cofnij, ponów
3. **nawigacja**: powiększ, pomniejsz, całość; w przeglądarkach obrazu także 1:1 i obrót;
   w GED View wstecz, dalej, start
4. **segment trybu dokumentu**, gdy program go ma: dwa do czterech przycisków sklejonych
   (`.seg`), jeden zawsze wciśnięty, ikona i krótkie słowo; gdy widać dwa dokumenty obok
   siebie, wciśnięte są oba (i w menu Widok oba mają ●)
5. **polecenia programu**: kilka grup najczęstszych (DRC, ERC, przegląd EMC, aktualizuj płytkę;
   build, debug; krok, dalej, stop), także przełączniki (od spodu) jako ikony wciśnięte
6. **spacer**, a za nim po prawej: lupa (otwiera szukanie w wierszu narzędzia) i **»**, gdy
   coś się nie zmieściło

Przyciski są **same ikony**, z podpowiedzią `Nazwa (klawisz)`, `aria-label` i `data-command`
z id polecenia. Wyjątek: segment i najwyżej jedna grupa akcji głównych programu (Build w
SELforge, Continue / Halt w SELscope) mogą mieć ikonę z podpisem.

**Co zasługuje na ikonę.** Polecenie, którego się używa wiele razy w jednej sesji i które
trzeba mieć pod palcem bez klawiatury. Reszta zostaje w menu. Praktycznie 12–24 przyciski;
więcej nie zmieści się na tablecie bez **»**.

**Brak miejsca.** Grupy od prawej (najpierw polecenia programu, nigdy plik, edycja ani
nawigacja) przechodzą w całości do menu **»**, w tej samej kolejności i z podpisami. Grupy nie
dzieli się w pół. Nic nie zawija.

**Ikony** rysuje program (SVG 24 × 24, kreska `currentColor`, jak `Icons.tsx` w SELtrace), bez
fontów ikon i bez emoji, żeby wyglądały tak samo w obu motywach i na każdym systemie. Ikona
znaczy to samo we wszystkich programach rodziny (lupa, dyskietka, ⛶ całość).

## 7. Paleta i wiersz narzędzia

**Narzędzie** to tryb wykluczający się z innymi: w danej chwili jedno. Program z kilkoma
(CAD View: zaznacz, dłoń, okno, pomiary, znaczniki; SELtrace: zaznacz, przewód, etykieta,
ścieżka, przelotka, strefa) ma **paletę** na lewej krawędzi obszaru dokumentu, pionową, same
ikony z klawiszem w podpowiedzi; wciśnięte jest narzędzie włączone. Narzędzia są też w menu
programu (Umieść, Trasowanie) jako pozycje ●. Escape wraca do narzędzia zaznaczania. Program
z jednym narzędziem nie dostaje palety na jeden przycisk: przełącznik idzie do nagłówka
panelu, z którym to narzędzie pracuje (Edytuj w panelu Osoba, Maluj w panelu Części).

Na dotyku paleta ma zawsze narzędzie **dłoń** (przesuwanie jednym palcem), bo jeden palec na
płótnie znaczy „użyj narzędzia”, a nie „przesuń widok” (rozdział [11](#11-dotyk)).

**Wiersz narzędzia** stoi bezpośrednio pod paskiem narzędzi i trzyma opcje włączonego
narzędzia: kolor, grubość, warstwa, szerokość ścieżki, odsuwanie, „dodaj do zaznaczenia”,
cofnij ostatni punkt, ✕ kończące narzędzie. Pojawia się całym wierszem, gdy narzędzie ma
opcje, i znika całym wierszem; paski nad nim nie zmieniają się ani o piksel. Tu wolno mieć
select i pole liczby, bo to opcje narzędzia. Ctrl+F (lub lupa) otwiera w tym samym wierszu
pole szukania z licznikiem trafień i ‹ ›; placeholder uczy składni (`find: USART2, PB3,
TIM*_CH1`). Pasek błędu sesji (SELscope) i pasek pracy agenta (SELtrace) to też wiersze tej
strefy.

## 8. Listwa i panele

**Listwa** to pionowy pasek zakładek na prawej krawędzi, widoczny zawsze, gdy dokument jest
otwarty (Pomoc także bez dokumentu). Zakładka to ikona z krótkim podpisem pod nią, więc listwa
ma stałą szerokość niezależną od języka. Zakładka otwartego panelu jest zaznaczona; kliknięcie
jej zamyka panel, kliknięcie innej przełącza. Panel jest jeden naraz (SELscope: drugi w dolnej
połowie, wybierany z nagłówka panelu, nie tylko Shift+klikiem), szerokość zmienia uchwyt na
lewej krawędzi (dwuklik albo podwójne dotknięcie: domyślna), wybór i szerokość są pamiętane.

Kolejność zakładek: najpierw o dokumencie (Właściwości, Osoba, Info, Warstwy, Arkusze), potem
wyniki (EMC, Elementy, Analizy), potem **Widok**, na dole po odstępie **Pomoc**. Zakładka może
nosić licznik w kółeczku (`EMC 12`, `Tabela 1200`). Zakładka bez danych dla tego dokumentu
jest wyszarzona, nie znika.

**Panel** zaczyna się od nagłówka: tytuł po lewej, małe kontrolki panelu po prawej (csv,
filtr, wszystkie / żadna, Edytuj). Treść przewija się w panelu, nie w oknie.

**Lista w panelu** (elementy, sieci, osoby, wyniki) ma **filtr** na górze, gdy pozycji może
być więcej niż ekran: słowa oddzielone spacją, każde musi się znaleźć (bez wielkości liter)
w którejś kolumnie; licznik „k z n” przy liście; Enter wybiera pierwszy wynik, Escape czyści
filtr. **Cały wiersz jest celem** (kliknięcie, dotknięcie), nie tylko etykieta w nim; wiersz
z kilkoma obiektami (np. `C1, C2, C3`) wybiera przy kolejnych kliknięciach kolejny, a małe
przyciski w wierszu dalej wybierają swój obiekt i nie przekazują kliknięcia wierszowi. Panele ze stanem
(przewinięcie, filtr, rozwinięcia) zostają zamontowane po schowaniu (`display: none`).

**Wąskie okno** (poniżej ok. 900 px albo w pionie na tablecie): panel nie ściska dokumentu,
tylko wysuwa się nad nim z prawej, a dotknięcie dokumentu obok go chowa; listwa zostaje.

## 9. Panel Widok (parametry wyświetlania)

Parametry wyświetlania to ustawienia, nie akcje: zmienia się je rzadziej, niż patrzy na
dokument, i chce się je widzieć razem. Każdy program ma na nie jeden panel:

| program | panel | co w nim |
|---------|-------|----------|
| GED View | **Widok** | pokolenia ↑ ↓, gałąź i osoba „od”, zdjęcia w ramkach |
| CAD View | **Widok** | czarno-biały, siatka przyciągania, warstwy |
| FITS View | **Skala** | rozciągnięcie, zakres, mapa kolorów, odwrócenie, kierunek wierszy |
| Part View | **Widok** | szkielet, siatka, osie |
| SELtrace | **Widok** | od spodu, dwa widoki obok siebie, obrysy wierzchu i spodu, tylko aktywna warstwa, siatka, jednostki, zapisane zestawy widoku |
| SELtrace | **Warstwy** | karty Warstwy i Obiekty; „Pokaż” (wszystko, miedź, wewnętrzne, wierzch, spód, montaż wierzchu / spodu, fab, nic, zapisane); kolor i widoczność warstwy; rodzaj obiektu: pokaż i krycie; kolory z pliku i do pliku |

**Warstwy i rodzaje obiektów** (programy z warstwami: SELtrace, CAD View, Part View). Panel
Warstwy ma dwie karty. **Warstwy**: wiersz na warstwę z polem widoczności, próbką koloru (dotknięcie
otwiera wybór koloru) i nazwą; dotknięcie nazwy robi warstwę aktywną. **Obiekty**: rodzaje
obiektów niezależnie od warstwy (ścieżki, przelotki, pady, strefy, grafika, teksty, oznaczenia,
wartości…), każdy z polem „pokaż” i suwakiem krycia 0–100 %; schowany rodzaj nie jest rysowany
ani wybierany kliknięciem, a otwory chowają się razem z padem albo przelotką. Na górze panelu
**„Pokaż”**: select z gotowymi zestawami (wszystko, sama miedź, wierzch, spód, montaż…)
i zapisanymi przez użytkownika, jak skrótowy wybór w KiCadzie; to select, nie rząd przycisków,
bo zestawów przybywa. Rdzeń oznacza każdy prymityw rodzajem obiektu, żeby strona nie zgadywała.

**Zestawy kolorów** w pliku: „Importuj kolory…” i „Eksportuj kolory…” w nagłówku panelu. Plik
własny to JSON `{"format": "<program>.colors", "version": 1, "name", "colors", "visible",
"objects"}`; import przyjmuje też motyw programu, z którego przychodzi dokument (motyw kolorów
KiCada), gdy da się go jednoznacznie przypisać warstwom. Wygląd zapisany w projekcie źródłowym
(w KiCadzie `.kicad_prl`: widoczne warstwy, rodzaje, krycie, aktywna warstwa, kontrast)
stosuje się przy otwarciu.

Układ: wiersze `etykieta  kontrolka`, kontrolki w jednej kolumnie po prawej; przełączniki jako
pola wyboru z podpisem, listy jako select pełnej szerokości. Częste przełączniki są też
w menu **Widok** jako ✓ i mają skrót (G siatka, P zdjęcia, I odwrócenie); panel pokazuje, co
jest włączone.

## 10. Pasek stanu i konsola

Pasek stanu trzyma **odczyty** (współrzędne kursora, zoom, zakres, liczby, zaznaczenie)
i **wybory kontekstu dokumentu**, klikalne jak `.status-btn` w SELforge, z menu otwieranym
w górę: arkusz i jego wystąpienie, aktywna warstwa, siatka (SELtrace), Model / Layout i strona
(CAD View, PDF View), HDU (FITS View), Część / Wariant (SELect), sesja (SELscope), gałąź gita
(SELforge), gałąź „od: …” (GED View). To jest *gdzie w dokumencie jestem*, a nie polecenie.

Po lewej wybory i odczyty, po prawej (`margin-left: auto`) autor lub stan zadania w tle. Błąd
zastępuje lewą stronę, na czerwono, z ✕. Diagnostyka (czasy wywołań, wersje) nie należy do
paska: jest w **Pomoc › O programie**.

Współrzędne i inne odczyty zmieniające się co ruch myszy słuchają **szyny zdarzeń**, a nie
stanu `App`, żeby ruch kursora nie renderował całej strony.

**Konsola** (gdy program ją ma) stoi nad paskiem stanu, na całą szerokość pod obszarem
dokumentu i panelem. Linia poleceń przyjmuje to samo co menu (ten sam rejestr), a pytania
polecenia (np. o punkt) zadaje w niej; na dotyku ma przyciski **Enter** i **Esc**, bo
klawiatura ekranowa nie ma Esc.

**Serwer zniknął** (zabity, awaria, koniec pracy): strona nie może wyglądać na działającą.
Strumień `/api/alive` otwiera `connectAlive` (`shell/ServerGone.tsx`), a `<ServerGone>` mówi
czerwonym paskiem na górze strony, że serwer programu przestał działać i trzeba go uruchomić
ponownie (z menu albo ze Start View); pasek znika sam, gdy serwer wróci pod tym samym adresem,
a po innym przebiegu serwera daje Wczytaj ponownie.

## 11. Dotyk

Program ma działać na tablecie bez klawiatury i myszy, i na laptopie z ekranem dotykowym,
gdzie ta sama osoba raz klika, raz dotyka. Nie robimy osobnego „trybu dotykowego”: ten sam
układ, większe cele, gdy wskaźnik jest gruby.

**Wielkość celów.** Jedna zmienna `--hit`:

```css
:root { --hit: 32px; }                         /* mysz */
@media (pointer: coarse) { :root { --hit: 44px; } }  /* palec */
```

Przyciski pasków, palety i listwy mają `min-width` i `min-height: var(--hit)`; pozycje menu
`min-height: var(--hit)`; odstęp między celami co najmniej 4 px (8 px przy grubym wskaźniku),
żeby palec nie trafiał w sąsiada. Uchwyty zmiany szerokości są cienkie wizualnie (4 px), ale
ich pole trafienia ma `var(--hit)` szerokości. Pola wyboru i przełączniki w panelach mają
klikalny cały wiersz z podpisem. 44 px to wymóg Apple HIG i WCAG 2.5.5; Material Design
zaleca 48 dp; mniejsze cele (WCAG 2.5.8: 24 px) tylko przy myszy.

**Nic tylko pod najechaniem.** Dotyk nie ma „hover”:

- podpowiedź przycisku (`Nazwa (klawisz)`) jest własnym komponentem, pokazywanym po
  najechaniu myszą **i po przytrzymaniu palcem** (ok. 500 ms; puszczenie po podpowiedzi
  nie wykonuje polecenia); atrybut `title` nie wystarcza, bo na dotyku się nie pokazuje;
- powód wyszarzenia jest w podpowiedzi i w menu (szary drugi wiersz pozycji);
- to, co program pokazuje pod kursorem (nazwa pinu, sieć, wartość piksela), jest też dostępne
  po dotknięciu: zaznaczenie trafia do panelu Właściwości i paska stanu;
- efekty `:hover` tylko w `@media (hover: hover)`, żeby na dotyku nie zostawały „przyklejone”;
- menu nie otwierają się ani nie przełączają najechaniem przy dotyku.

**Nic tylko modyfikatorem, prawym klikiem ani dwuklikiem.**

- Shift+klik (dodaj do zaznaczenia) ma odpowiednik: przełącznik „dodaj do zaznaczenia”
  w wierszu narzędzia zaznaczania; Ctrl+klik, Alt+klik tak samo;
- prawy klik = przytrzymanie palcem (menu podręczne), a wszystko z menu podręcznego jest
  w menu;
- dwuklik (wejdź do arkusza, edytuj tekst) = podwójne dotknięcie **i** pozycja menu
  („Wejdź do arkusza”, „Edytuj…”);
- skrót klawiszowy zawsze ma pozycję menu (reguła 1).

**Płótno.** Zdarzenia wskaźnika (`pointerdown / move / up`, `setPointerCapture`), nie myszy;
`touch-action: none` tylko na płótnie, reszta strony przewija się zwyczajnie. Gesty:

| gest | działanie |
|------|-----------|
| jeden palec | włączone narzędzie (zaznacz, rysuj, trasuj); z narzędziem dłoń: przesuwanie |
| dwa palce | przesuwanie i zoom szczypnięciem, przy każdym narzędziu; rozpoczęty ruch narzędzia jest wtedy przerywany bez skutku |
| przytrzymanie | menu podręczne tego, co pod palcem |
| podwójne dotknięcie | to, co dwuklik myszą |
| kółko myszy, gładzik (dwa palce) | zoom i przesuwanie jak dziś |

Palec zasłania punkt, który wskazuje. Narzędzia rysujące i trasujące pokazują przy dotyku
celownik i podgląd nad palcem (przesunięty o ok. 40 px w górę), a punkt przyciąga się do
siatki i do pinów jak myszą; współrzędne są w pasku stanu. Zaznaczanie palcem ma większy
promień trafienia niż myszą (`pointerType === "touch"`).

**Klawiatura ekranowa.** Pola mają `inputmode` (liczby: `decimal`) i `enterkeyhint`; układ
okna używa `100dvh` i nie przesuwa pasków, gdy klawiatura zmniejsza widok (`visualViewport`);
pole w konsoli lub wierszu narzędzia zostaje widoczne nad klawiaturą.

**Strona.** `<meta name="viewport" content="width=device-width, initial-scale=1">`; zoom
całej strony szczypnięciem nie jest blokowany poza płótnem. Okna dialogowe mieszczą się na
ekranie 768 × 1024 w pionie, przyciski OK / Anuluj zawsze widoczne (treść przewija się
w oknie).

**Testy.** Testy przeglądarki mają drugi projekt Playwright z `hasTouch: true` i oknem
tabletu (1024 × 768 i 820 × 1180): otwarcie menu i wykonanie polecenia dotknięciem,
przytrzymanie = podpowiedź i menu podręczne, szczypnięcie = zoom, panel nad dokumentem
w pionie. Zrzuty do podręcznika robi skrypt w obu oknach i obu motywach.

## 12. Klawiatura, motyw, tłumaczenia

Każdy program ma interfejs co najmniej po polsku i po angielsku, przełączany w Widok › Język
(na początku język przeglądarki), z katalogu tłumaczeń, do którego kolejny język dochodzi jako
kopia pliku angielskiego; podręcznik w obu językach.

- **Skróty** w fazie przechwytywania, ze sprawdzeniem, czy kombinacja nie należy do
  przeglądarki (Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab nie do wzięcia; Alt+litera otwiera menu
  przeglądarki, więc pasek menu nie ma akceleratorów Alt). Skrót jest w podpowiedzi
  (`Całość (F)`) i w menu po prawej. Pomoc › Skróty pokazuje tabelę z rejestru, w niej można
  je zmieniać, gdy program na to pozwala.
- **Motyw** przez `:root[data-theme]` i wspólne zmienne (`--panel`, `--line`, `--dim`,
  `--brand`, `--hit`); oba motywy sprawdzone przy każdej zmianie interfejsu. Ikona motywu
  nie zmienia się ze słońca w księżyc; stan widać w Widok › Motyw. Motyw, język i inne wybory
  strony trzyma serwer programu (`registerPrefs`, `loadPrefs` z `shell/prefs.ts`), nie tylko
  localStorage: port, a z nim pamięć przeglądarki, zmienia się przy każdym starcie.
- **Tłumaczenia**: podpisy poleceń, opisy i pytania z katalogu tłumaczeń po `id` polecenia
  (`mi.<id>`, `desc.<id>` jak w SELtrace), menu po ścieżce (`mi.File/Export`). Angielski to
  tekst źródłowy, inne języki to kopia jego pliku przetłumaczona; test sprawdza, że żadnego
  klucza nie brakuje. Słownik funkcji (`people_n(n)`) dla liczebników, nie szablony.
  Pasek menu po przetłumaczeniu ma inną szerokość: próg składania do ☰ liczy się po
  przetłumaczeniu (rozdział [5](#5-pasek-menu)).

## 13. Mapa dla każdego programu

Wersja 1 jest zrobiona w GED View, CAD View, FITS View, Part View i SELscope; wersja 2
w SELtrace (wzór dla pozostałych: `Menu.tsx`, `Toolbar.tsx`, `Shell.tsx`, `Help.tsx`). Przejście na wersję 2 w każdym
programie to te same kroki:

1. rejestr poleceń (rozdział [4](#4-polecenie-jedna-definicja)) z dzisiejszych akcji, skrótów
   i pozycji menu ▾;
2. pasek menu z rejestru: dzisiejsze **Plik ▾** staje się pierwszym menu, ⋯ rozchodzi się do
   Widok (motyw, język) i Pomoc;
3. pasek narzędzi: dzisiejsze ikony nawigacji i segment przenoszą się z belki, dochodzą
   plik i cofnij / ponów tam, gdzie program edytuje;
4. dotyk: `--hit`, własna podpowiedź z przytrzymaniem, gesty na płótnie, projekt testów
   z `hasTouch`.

Listwa, panele, panel Widok, wiersz narzędzia i pasek stanu z wersji 1 zostają bez zmian.

| program | menu | pasek narzędzi | do zrobienia poza krokami 1–4 |
|---------|------|----------------|-------------------------------|
| GED View | Katalog, Edycja, Widok, Osoba, Pomoc | otwórz · wstecz, dalej, start, całość · Wykres / Promienisty · szukaj | Edytuj zostaje w nagłówku panelu Osoba, dochodzi Osoba › Edytuj |
| CAD View | Plik, Edycja (kopiuj, znajdź), Widok, Narzędzia (paleta), Pomoc | otwórz, drukuj · całość, ⟲ ⟳, + − · Model / Layout | |
| PDF View | Plik, Edycja, Widok, Narzędzia (paleta 16 narzędzi), Pomoc | otwórz · nawigacja | układ wg wersji 2 od razu |
| Photo View | Plik, Edycja, Widok, Pomoc | otwórz · nawigacja · obrót | układ wg wersji 2 od razu |
| FITS View | Plik, Widok, Analiza (Profil, Track), Pomoc | otwórz, zapisz PNG · całość, 1:1, + − · Profil, Track | pasek klatek kostki zostaje jako wiersz narzędzia |
| Part View | Plik, Edycja (cofnij malowanie), Widok, Pomoc | otwórz, zapisz · cofnij, ponów · całość · szkielet, siatka, osie (✓) | |
| CIQ View | Plik, Edycja, Widok, Analiza, Pomoc | otwórz · nawigacja · Zdjęcie / Wyniki · Uruchom, Zatrzymaj, Najlepsze · Raport | |
| MORSE Editor | Patch / Arpeggiator / Tracker (jako Plik, według segmentu), Presety (tylko Patch: 23 presety w sześciu podmenu), Edycja, Widok, Odtwarzanie, Pomoc | nowy, otwórz, zapisz · cofnij, ponów · Patch / Arp / Tracker · graj, stop, nagrywaj (Tracker) · Wyślij | F5–F8 to transport trackera w trackerze, a Wyślij i Odbieraj w pozostałych trybach, więc rejestr powstaje dla bieżącego trybu; odnośniki przepisów działające w edytorze (`morse:preset/…`) w `shell-extra/helpActions.ts` |
| SELforge | Plik (foldery, ostatnie, hosty), Edycja, Widok, Projekt, Build, Debug, Zadania, Pomoc | zapisz · build, Debug / Release, debug (z podpisami) · Ctrl+P | Go to file: Plik › Przejdź do pliku… i Ctrl+P; Terminal, Serial: konsola |
| SELscope | Sesja, Wykonanie, Widok, Pomoc | continue, halt, next, step, finish (z podpisami) · nexti, stepi, reset, load, restart | drugi panel z nagłówka panelu, nie tylko Shift+klik |
| SELect | Projekt, Edycja, Widok, Pomoc | zapisz, pobierz · Pins / GPIO / Clocks · + −, całość · szukaj | Save all do Projekt |
| PC View | Widok (z Hosty…, Alerty…), Pomoc | odśwież | |
| CAN View | Plik, Edycja, Widok, Wykres, Magistrala, Pomoc | otwórz · Ślad / Według ID / Wykres · pierwsza, ostatnia (na wykresie: + − cały zapis, znacznik) · znajdź, poprzednie, następne · połącz, pauza, wyczyść, nagrywaj (sesja na żywo) | układ wg wersji 2 od razu; wiersz narzędzia: Filtr i Znajdź; polecenia wykresu w osobnym menu, bo Widok nie mieścił się w złożonym ☰ |
| CAM View | Plik, Widok, Pomiar, Kamera, Pomoc | strumień, zdjęcie, nagrywanie, zapis widoku · dopasuj, 1:1, + − · nasycenie, siatka | układ wg wersji 2 od razu; narzędzia (Przesuń / Obszar / Linia / ROI) na palecie przy lewej krawędzi obrazu, Escape wraca do Przesuń, i w menu Pomiar; palcem punkt rysowania 40 px nad palcem pod krzyżem (rozdz. 11); panele: Kamery, Funkcje, Obraz, Widok, Pomiar, Zapis; sprawdzony tylko na kamerze testowej SDK |
| Signal View | Plik, Edycja, Widok, Sygnał, Pomoc | otwórz, wczytaj ponownie, zapisz układ · całość, + −, do kursorów · poprzednie i następne zbocze · kursor A / B · znajdź wartość, usuń wiersz | układ wg wersji 2 od razu; polecenia wiersza i kursorów w osobnym menu Sygnał; panele: Sygnały, Dekodery, Pomiar, Znaczniki; dekodery sprawdzone tylko na przebiegach wygenerowanych |
| Build View | Plik, Edycja, Widok, Pomoc | otwórz, wczytaj ponownie, porównaj z · Pamięć / Symbole / Zmiany / Historia / Czasy / Ostrzeżenia · poziom wyżej, różnica · znajdź symbol | układ wg wersji 2 od razu; tryby dokumentu jako przełącznik na pasku i klawisze 1–6; panele: Regiony, Szczegóły, Odrzucone |
| Flow View | Plik, Edycja, Widok, Diagram, Pomoc | nowy, otwórz, zapisz · cofnij, ponów · + −, całość, 1:1 · Skrypt / Diagram, obok siebie · SVG, PNG, kopiuj obraz · narysuj ponownie, przejdź do błędu · znajdź | układ wg wersji 2 od razu; dokument to skrypt Mermaid (`.mmd`) albo dokument Markdown, którego bloki `mermaid` są diagramami: wybór w pasku stanu („Diagram 2 / 3 ▴”), w panelu Diagramy i klawiszami; fragmenty składni w panelu Wstaw i w menu Diagram (podmenu dla każdego rodzaju diagramu, w diagramie innego rodzaju wyszarzone z powodem); błąd skryptu w pasku stanu, klikalny (przejście do wiersza); panele: Wstaw, Diagramy, Widok, Pomoc; wiersz narzędzia: Znajdź; segment Skrypt / Diagram ma wciśnięte oba, gdy stoją obok siebie; okna Otwórz i Zapisz pokazują foldery komputera, na którym działa program (strona nie ma dostępu do dysku); wybory strony (motyw, język, ostatnie dokumenty) trzyma serwer w `settings.json`, bo adres strony zmienia się z każdym uruchomieniem i `stored()` by ich nie zachowało; `flow-view render` rysuje skrypt do SVG albo PNG bez okna; **zrobione** (30 listopada 2026, `shell/` 2.2, podręcznik `docs/podrecznik.md` i `docs/manual.md`, testy `e2e/window.test.ts`) |
| HAPLA Home | Dom (w miejscu Pliku: widoki domu, nowa grupa świateł, odśwież, wyloguj), Widok, Dane, Automatyka, System, PLC, Pomoc | widoki domu · widoki danych · Automatyzacje, Urządzenia, System, Programy PLC · odśwież | panel domu z repozytorium HAPLA-HA (`frontend/home/`), wersja na laptopa; HAPLA Wall, Room i Mobile są na małe wyświetlacze i zostają poza manifestem; widok jest pozycją ● menu i klawiszem 1–0; widok, którego nie ma w konfiguracji Core albo który jest tylko dla administratora, zostaje wyszarzony z powodem; panele: Alarm, Asystent, Pomoc; tylko po polsku; **zrobione** (28 listopada 2026, `shell/` 2.2, podręcznik `doc/home_manual.md`, testy `frontend/e2e/home.test.mjs`) |
| Start View | Plik (dodaj program, aktualizacje), Widok, Pomoc | — | narzędzia SEL mają jeden kafel, SELstart: tę samą stronę (`sel-start`) z kaflami samych narzędzi SEL; kafle są treścią; klawisze 1–9 mają odpowiednik w dotknięciu kafla; **zrobione** (24 listopada 2026, `shell/`, podręcznik `docs/podrecznik.md`, testy `e2e/window.test.ts`) |

**Stan przejścia (24 listopada 2026).** CAD View, Part View, PDF View, Photo View, CIQ View,
FITS View, GED View, PC View, MORSE Editor, CAN View, CAM View, Signal View, Build View, SELforge, SELect i SELscope mają okno według wersji 2
(pasek menu z rejestru, pasek narzędzi, listwa) na kopii `shell/` 2.2 (rozdział
[14](#14-wspólny-kod)). Wszystkie mają interfejs i podręcznik po polsku i angielsku, ze
zrzutami w obu językach (SELscope także zrzuty z płytki Nucleo-G474RE, `doc/screenshots.mjs`).

HAPLA Home (28 listopada 2026) ma okno według wersji 2 na tej samej kopii `shell/`, na razie
tylko po polsku i ze zrzutami w jednym języku.

Flow View (30 listopada 2026) ma okno według wersji 2 na tej samej kopii `shell/`, od początku
po polsku i angielsku, ze zrzutami w obu językach; testy przeglądarki mają okno z myszą i dwa
okna tabletu (`hasTouch`).

Zostało:

- lewe kolumny zamiast listwy po prawej: SELforge (pliki, git, szukaj), CIQ View (pliki,
  moduły);
- własne dodatki w `shell-extra/`, do wzięcia do `shell/`: MORSE Editor `helpActions.ts`
  (odnośnik podręcznika, który wykonuje akcję programu; `HelpPanel` rysuje dziś nieznany
  odnośnik jako zwykły tekst);
- podmenu dłuższe niż okno nie przewija się (MORSE Editor ominął to, dzieląc presety na
  grupy): do poprawienia w `shell/MenuBar.tsx` i `shell.css`.

**SELtrace** (zrobione według wersji 2, 22 listopada 2026; podręcznik ze zrzutami w `docs/podrecznik.md`, testy dotyku w `gui/e2e/touch.test.mjs`)

| było | jest |
|------|--------|
| menu znikają zależnie od aktywnego edytora (Trasowanie bez płytki) | menu stoją zawsze; pozycje wyszarzone z powodem |
| zębatka Ustawienia w pasku narzędzi, Narzędzia › Ustawienia… | Narzędzia › Ustawienia…; motyw i język w Widok |
| Wyjścia w pasku narzędzi tylko z płytką | zawsze, wyszarzone bez płytki |
| pole szukania w pasku narzędzi | lupa w pasku; szukanie w wierszu narzędzia (Ctrl+F) |
| Płytka / Oba / Schemat / 3D | segment Płytka / Schemat / 3D; Oba (obok siebie) w panelu Widok i Widok › ✓ Obok siebie |
| wiersz „Nic nie zaznaczono…” pod paskami | pasek stanu: zaznaczenie, klikalne (sieć, element) |
| nazwa arkusza nad schematem, wybór wystąpienia w panelu Arkusze | pasek stanu: Arkusz ▴ z wystąpieniami |
| lewy panel (Warstwy, Arkusze) i prawe zakładki poziome (Właściwości, EMC, Dostawcy, Elementy, Analizy) | jedna listwa po prawej; liczniki EMC i Elementy; Widok i Pomoc |
| od spodu, obrysy, tylko aktywna warstwa, zapisane zestawy | panel Widok; od spodu także ikona w pasku i Widok › ✓ |
| opcje trasowania tylko klawiszami (S, V, szerokość) | wiersz narzędzia przy Trasuj; klawisze zostają |
| przycisk ⤢ na każdym płótnie | usunięty (Całość w pasku narzędzi, F) |
| paski błędu i „zadanie gotowe” | pasek stanu |
| pasek pracy agenta | wiersz narzędzia, całym wierszem |
| czasy wywołań i wersja rdzenia w pasku stanu | Pomoc › O programie |
| linia poleceń | konsola; na dotyku przyciski Enter i Esc |
| płótna: mysz | zdarzenia wskaźnika, gesty z rozdziału 11, celownik nad palcem przy rysowaniu i trasowaniu |
| przy otwarciu obok siebie wciśnięty jeden widok | wciśnięte oba widoczne (Płytka i Schemat) |
| + − powiększały względem środka | + − powiększają względem kursora, gdy jest nad płótnem |
| Motyw ▸ i Język ▸ ucięte przez przewijane menu | podmenu obok wiersza (`position: fixed`) |
| Plik bez ostatnich | Plik › Otwórz ostatnie ▸ (24 listopada 2026) |
| Elementy: wybór małą etykietą | filtr nad listą, cały wiersz klikalny |
| Warstwy: same warstwy, przyciski grup | karty Warstwy / Obiekty, „Pokaż” jako select, kolory z pliku (także motyw KiCada), wygląd z `.kicad_prl` |
| Projekt › Stackup, Klasy sieci: okna parametrów polecenia CLI | okno Ustawienia płytki z zakładkami Stackup i Klasy sieci (rozdział 16) |

## 14. Wspólny kod

Repozytorium **View-Shell** jest **jedynym źródłem** wspólnego kodu: okna (`shell/`),
aktualizacji programu (`upgrade/`) i tego manifestu; opis części i dziennik zmian są w
`shell/README.md`. Programy mają je jako submoduł gita w `src/view-shell/` i nie zmieniają go
u siebie: to, czego program potrzebuje ponad nią, leży w jego `shell-extra/`,
dopóki nie wejdzie do `shell/`, a programy nie przesuną submodułu. Wersja 2 (`shell 2`, 24 listopada
2026) zebrała dodatki jedenastu programów; wersja 2.1 (`shell 2.1`, tego samego dnia) poprawiła
to, czego im po przejściu brakowało: zwykłe klawisze kontrolki w fokusie zostają przy niej (suwak:
strzałki, Home/End, PageUp/Down; select: litery i strzałki; pole wyboru i radio: Space), klawisz F
polecenia pod otwartym menu albo oknem jest zjadany (F5 nie przeładowuje strony), zamknięty
`<dialog>` nie jest oknem, akordy (Ctrl+K Ctrl+S) w menu i w regule 1 w całości, grupy palety,
dwuklik przeglądarki po podwójnym dotknięciu, przewijanie podręcznika w najbliższym przewijanym
pudełku; lista obejść do usunięcia w programach jest w `shell/README.md`. Ogólne nazwy klas (`.menu`, `.toolbar`, `.help`,
`.panel-head`…) należą do `shell.css`: program ich nie definiuje dla swoich elementów.

Co już jest w `shell/` i skąd przyszło; części jeszcze nieobecne bierze się z SELtrace przy
pierwszym programie, który ich potrzebuje, i dokłada do `shell/`:

| część | w `shell/` | skąd |
|-------|-----------|------|
| `Command`, rejestr, `buildMenus`, `checkRegistry` | `commands.ts` | SELtrace (`commands.list` rdzenia, `Menu.tsx`) |
| klawisze: `comboOf`, `keyLabel` (także akordy), `also`, `bindShortcuts` z `aside` i `inFields`, `controlKeeps` | `commands.ts` | CAD View, Photo View, FITS View, GED View, SELect, SELscope (`shell-extra/`); 2.1: Photo View, Part View, SELscope, SELect, SELforge |
| `MenuBar` (podmenu `position: fixed`, ☰, `nameRoom`, podpowiedź pozycji `tip`) | `MenuBar.tsx` | SELtrace (`Menu.tsx`), CAD View |
| `Toolbar`, grupy, `Seg`, menu **»**, `ToolButton`, `toolOf` | `Toolbar.tsx` | SELtrace (`Toolbar.tsx`), GED View (`.seg`); **»** nowe |
| `ToolPalette` (2.1: `groups`) | `Toolbar.tsx` | CIQ View (`Palette.tsx`), CAD View (`.palette`); grupy: PDF View |
| `Icon` | `Icons.tsx` | SELtrace (`Icons.tsx`) |
| podpowiedź: `useTip`, `TipButton`, `TipLink`, `TipSpan`, `holdTitles` | `Tip.tsx` | nowe; `TipSpan` z PC View, FITS View, Photo View; `holdTitles` z SELforge, FITS View, CIQ View |
| `usePointerGestures` (dwa palce, przytrzymanie, podwójne dotknięcie, kółko, przesunięcie w bok) | `gestures.ts` | CAD View, Photo View, CIQ View |
| `Rail` (znaczniki, grupy, Shift, wyszarzone z powodem), `SidePanel` (`KEEP_PANEL`, `hidden`) | `Rail.tsx` | GED View, SELscope (`MarkedRail`), Part View, PDF View |
| `StatusButton` (nagłówki, filtr, akcje, `open`), `MenuButton` | `Status.tsx` | SELforge (`.status-btn`), SELect (`StatusMenu`), SELscope (`MenuButton`) |
| `HelpPanel` (zagnieżdżone listy, `<img>`, kotwice bez polskich znaków, kilka dokumentów) | `Help.tsx` | SELtrace, GED View (`Help.tsx`), PC View, SELect |
| `storage` (`stored` / `store`) | `store.ts` | GED View |
| `loadPrefs` (wybory strony trzymane przez serwer, `registerPrefs`, `/api/prefs`: przetrwają start na innym porcie) | `prefs.ts`, `server/prefs.ts` | nowe (12.2026); `upgrade.json` z `upgrade/` |
| `connectAlive`, `ServerGone` (pasek „serwer przestał działać”, powrót pod tym samym adresem, Wczytaj ponownie po innym przebiegu) | `ServerGone.tsx` | Start View (`lost`), SELforge (`LinkBanner.tsx`) (12.2026) |
| `About` (Pomoc › O programie), `/api/about`, lista zmian przy budowaniu | `About.tsx`, `about/`, `tools/about.mjs` | nowe (12.2026); okna „O programie” CAD View, FITS View, Part View i in. |
| `Confirm` (pytanie: Zapisz / Nie zapisuj / Anuluj, Zastąp / Anuluj), `useConfirm`, `guardUnsaved`, `writeAsking` (409 jako pytanie o zastąpienie), `guardUnload` (zamknięcie strony ze zmianami) | `Confirm.tsx`, `unsaved.ts` | MORSE Editor (12.2026) |
| zmienne `--hit`, style stref | `shell.css` | GED View (`:root`), SELtrace |
| `bus`, stan w hookach | — | SELforge (`appState.ts`) |
| `Welcome` z ostatnimi | — | GED View (`Catalog.tsx`), SELforge (`Welcome.tsx`) |
| `ToolOptions` (wiersz narzędzia) | — | CAD View (kolory, grubości, cofnij), SELtrace (`ToolStrip`) |
| filtr listy, cały wiersz | — | SELtrace (`Panels.tsx`: `BomPanel`) |
| `LayersPanel` z kartami, `appearance.ts` (rodzaje, zestawy kolorów, motyw KiCada) | — | SELtrace |
| `SetupDialog` (okno ustawień z zakładkami) | — | SELtrace (`Setup.tsx`) |

Stan z logiką w hookach (`useTabs`, `useCommands`, `usePanels`), nie kolejne `useState`
w `App.tsx`. Nic w tle: listy na żądanie, sprawdzenie dysku przy powrocie okna, zadania
pojedynczo. Przewodnik dewelopera każdego programu ma rozdział *jak dodać polecenie, przycisk,
panel, skrót*, który odsyła tutaj.

## 15. Lista kontrolna

Przed dodaniem kontrolki odpowiedz, czym ona jest:

- **polecenie** (robi coś raz) → rejestr i menu; ikona w pasku narzędzi tylko, gdy używa się
  go wiele razy w sesji; skrót, gdy częste; menu podręczne, gdy dotyczy tego, co pod kursorem
- **zmienia, co jest rysowane** → segment w pasku narzędzi i Widok (●); najwyżej jeden segment
- **zmienia, jak jest rysowane** → panel Widok; częste także Widok (✓) i skrót
- **włącza tryb pracy** → paleta (gdy narzędzi jest kilka) i menu programu (●), albo nagłówek
  panelu, z którym pracuje
- **jest opcją trybu** → wiersz narzędzia; pojawia się z trybem
- **otwiera panel** → zakładka na listwie i Widok › Panele; licznik, jeśli coś liczy
- **dotyczy tylko panelu** → nagłówek panelu
- **mówi, gdzie jestem albo co widzę** → pasek stanu; klikalne, jeśli to wybór
- **dotyczy programu, nie dokumentu** → Widok (motyw, język) albo Pomoc
- **jest ustawieniem dokumentu** (stos warstw, klasy, reguły) → zakładka okna ustawień
  dokumentu, nie okno parametrów jednego polecenia

I zawsze:

- jest w menu, a wyszarzona ma powód;
- trafia się w nią palcem (`--hit`), działa bez najechania, bez prawego klika, bez
  modyfikatora i bez klawiatury;
- podpowiedź z klawiszem, także po przytrzymaniu;
- podpis przetłumaczony we wszystkich językach;
- oba motywy, oba okna testów (mysz i tablet);
- podręcznik i zrzuty uzupełnione w tym samym commicie.

## 16. Okno ustawień dokumentu

Okno parametrów polecenia (pola z rejestru, OK) wystarcza poleceniu, które robi coś raz:
„dodaj warstwę”, „wstaw arkusz”. Nie wystarcza do **ustawień dokumentu**, które się ogląda,
porównuje i poprawia po kawałku: stos warstw, klasy sieci, reguły, pary różnicowe, warianty,
cele kompilacji. Wtedy program ma **jedno okno ustawień z zakładkami** (SELtrace: Projekt ›
Ustawienia płytki, zakładki Stackup i Klasy sieci), a pozycje menu (Projekt › Stackup…,
Projekt › Klasy sieci…) otwierają je na swojej zakładce.

- **Pokazuje stan, nie formularz polecenia.** Zakładka czyta dokument (zapytanie rdzenia)
  i pokazuje go tak, jak się o nim myśli: stos warstw jako rysunek pasków w skali grubości
  i tabela warstw; klasy jako tabela klasa × parametr.
- **Częsta zmiana to jeden przycisk.** „+2 wewnętrzne” / „−2 wewnętrzne” i liczba warstw
  miedzi jako select, a nie wpisywanie listy warstw; dodanie klasy to pole nazwy i „Dodaj”,
  usunięcie to ✕ w wierszu (poza klasą domyślną). Zmiana struktury (liczba warstw) wykonuje się
  od razu i zachowuje to, co już wpisano (materiały warstw o tej samej nazwie).
- **Edycja w tabeli, zatwierdzenie raz.** Pola wiersza mają etykiety (`Materiał Dielectric 1`,
  `Ścieżka Power`) dla czytników i testów; Przywróć i Zastosuj są aktywne dopiero po zmianie;
  stopka ma podpowiedź
  (np. suma grubości wobec grubości płytki), **Przywróć** i **Zastosuj**. Zastosuj to jedno
  polecenie (albo kilka w jednym kroku cofania), więc Edycja › Cofnij cofa całość.
- **Zamyka się zawsze:** ✕, Escape (nasłuch na oknie, bo po Zastosuj pola bywają wyłączone
  i fokus ginie), klik obok. Na wąskim ekranie okno zajmuje prawie całą szerokość, rysunek
  ustępuje tabeli, tabela przewija się w poziomie wewnątrz okna, cele dalej mają `--hit`.
- **Każda zmiana to polecenie z rejestru**, jak w CLI: okno jest tylko wygodniejszą twarzą
  tych samych poleceń, a podręcznik opisuje okno, nie polecenia.

**Pytanie** (`shell/Confirm.tsx`) to małe okno tej samej rodziny: tytuł, jedno zdanie,
odpowiedzi od lewej, domyślna w kolorze akcentu z fokusem (Enter); Escape i klik obok to
Anuluj; przyciski mają `--hit`. Akcja, która porzuciłaby niezapisane zmiany (Otwórz, Nowy, inne
zdjęcie, inny folder), najpierw pyta **Zapisz / Nie zapisuj / Anuluj** (Zapisz to zwykły zapis
programu, potem akcja), zamknięcie strony ze zmianami pyta przeglądarka (`beforeunload`), a zapis
jako na plik, który już jest, pyta **Zastąp / Anuluj**: serwer odmawia (409), dopóki strona nie
powie `overwrite: true` (`shell/unsaved.ts`). Bez okna `confirm()` przeglądarki.

Kandydaci w innych programach: SELforge (cele kompilacji, toolchain, hosty), SELect (zegary,
pinout jako ustawienia projektu), SELscope (sesja: interfejs, prędkość, plik ELF), CAD View
(warstwy i style wydruku).
