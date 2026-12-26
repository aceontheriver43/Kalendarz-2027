# MY LIFE 2027 – Personal Dashboard

Prywatne centrum zarządzania czasem: praca, studia MBA, treningi biegowe, zawody (Korona Półmaratonów Polskich),
rodzina, zadania i cele. Działa na komputerze i telefonie (PWA), po polsku, w strefie **Europe/Warsaw**
(z obsługą zmiany czasu).

➡️ **Wdrożenie krok po kroku:** [docs/WDROZENIE.md](docs/WDROZENIE.md)

## Funkcje

- **Dashboard** – KPI (km tydzień/miesiąc/rok, treningi, Korona, najbliższy start/zjazd/egzamin, godziny pracy/nauki/treningu), plan dnia, 7 dni, wolny czas, cele, zadania, ostrzeżenia.
- **Kalendarz** (FullCalendar) – dzień / tydzień / miesiąc / rok / agenda, drag & drop, zmiana długości, dodawanie kliknięciem, edycja, duplikowanie, kopiowanie na +7 dni, wydarzenia cykliczne, edycja jednej instancji / kolejnych / całej serii, filtry kategorii, wyszukiwanie, cofanie (Ctrl+Z), przeciąganie zadań na kalendarz. Na telefonie: przytrzymanie = przesuwanie + formularz zmiany terminu.
- **Praca** – pon–pt 7:30–15:30 na cały rok bez świąt ustawowych (z Wigilią od 2025), urlopy zastępujące blok pracy, praca zdalna, delegacje, spotkania, praca w weekend, wyłączanie harmonogramu.
- **Sport** – edytowalny plan (wt 10 km, czw 10 km, nd 15 km), rejestr wykonania (dystans, czas, tempo, tętno, samopoczucie, zmęczenie), wykresy plan vs wykonanie, historia, rekordy, odliczanie.
- **Zawody** – karty startów ze wszystkimi polami, statusy, przypomnienie o zapisach; **Korona Półmaratonów Polskich 2027** (zweryfikowany regulamin: 5 z 10 biegów, zgłoszenie do 15.11.2027) z osobnym postępem zapisów i ukończeń.
- **MBA** – pełny harmonogram z pliku uczelni (semestry I–III, prowadzący, zajęcia projektowe), egzaminy z odliczaniem, postęp, oceny, linki do materiałów, notatki, sesje nauki.
- **Asystent planowania** (deterministyczne reguły, bez płatnego AI) – konflikty, trening vs MBA/praca z propozycją nowego terminu, start zamiast długiego wybiegania, tapering, regeneracja, start+egzamin, zapisy, bloki nauki przed egzaminem, przeciążone dni, brak odpoczynku, podsumowanie km. **Każda zmiana wymaga kliknięcia.**
- **Zadania** (podzadania, priorytety, termin, rezerwacja czasu) i **Cele** (roczne/kwartalne/miesięczne, mierzalne, kamienie milowe).
- **Dane** – zapis trwały (przeglądarka, a po zalogowaniu chmura Supabase), eksport ICS/CSV, kopia JSON i przywracanie, import ICS, nowy rok i kopiowanie harmonogramów.
- **Google Calendar** – logowanie Google, dwukierunkowa synchronizacja z kalendarzami „MY LIFE – …”, import (tylko odczyt) z wybranych kalendarzy, podgląd przed pierwszym importem, brak duplikatów, synchronizacja usunięć, rozwiązywanie konfliktów (wygrywa nowsza zmiana, historia), automatyczna synchronizacja.
- **Import treningów** – pliki FIT, TCX, GPX i ZIP z zegarka lub ze Stravy: podgląd, dopasowanie do planu, bez duplikatów. Pliki są czytane w przeglądarce.

## Architektura

| Warstwa | Wybór | Dlaczego |
|---|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS | szybki, darmowy hosting na Vercel, PWA |
| UI | własne komponenty w stylu shadcn/ui + ikony Lucide, font Plus Jakarta Sans | mniej zależności, pełna kontrola nad motywem jasnym/ciemnym |
| Kalendarz | FullCalendar 6 + luxon (strefy czasowe) | dojrzały drag & drop, także na dotyku |
| Wykresy | Recharts | |
| Stan | Zustand + localStorage (offline-first) | aplikacja działa od razu, bez konfiguracji |
| Chmura | Supabase (PostgreSQL, Auth, RLS) | darmowy plan, logowanie Google |
| Google | OAuth 2.0 (refresh token szyfrowany AES-256-GCM), Calendar API v3, syncToken | minimalne uprawnienia |

```
src/
  app/                  strony (dashboard, kalendarz, sport, zawody, mba, praca, zadania, cele, statystyki, ustawienia)
  app/api/google/*      serwer: OAuth, lista kalendarzy, synchronizacja, rozłączenie
  components/           UI, kalendarz, formularz wydarzenia, asystent, integracje
  lib/                  model danych, generatory harmonogramów, święta, statystyki, asystent, eksport, gsync
  lib/cloud/            synchronizacja z Supabase w przeglądarce
  lib/server/           kod tylko serwerowy (tokeny, szyfrowanie)
  store/                stan aplikacji (Zustand)
supabase/migrations/    schemat bazy z RLS
tests/                  testy (Vitest)
```

**Model danych:** wydarzenia cykliczne (praca, treningi) są zapisywane jako pojedyncze instancje z `seriesId`.
Dzięki temu edycja jednego dnia, urlop, konflikty, statystyki i synchronizacja z Google są proste i niezawodne.
Zmiana planu regeneruje tylko przyszłe, niezmienione ręcznie instancje (historia i wykonane treningi zostają).

## Dane do weryfikacji (oznaczone „!” w aplikacji)

- Godziny egzaminów MBA (23.01, 13.06, 7.11.2027) – harmonogram podaje „godziny poranne”.
- Data wizyty studyjnej Maspex – harmonogram podaje tylko „październik”.
- Godziny startów półmaratonów; termin zapisów na Wrocław (1.01.2027, 12:00 – wg Twoich informacji) i Kraków.
- Medio Maratón Valencia 2027 – data nieopublikowana / niepotwierdzona.
- Wings for Life World Run Poznań – 9.05.2027, 13:00 wg oficjalnej strony (stan 20.12.2026: „Sold out”).
- 24.10.2026 i 5.09.2027 – dwa przedmioty w jednym bloku godzin (brak podziału w harmonogramie).

## Testy

```bash
npm test
```

Obejmują: święta (Wielkanoc, Boże Ciało, Wigilia), liczbę dni pracy, zmianę czasu (marzec/październik), generator treningów,
import MBA, Koronę (zapis ≠ ukończenie), asystenta (MBA w niedzielę → sobota, start zamiast długiego biegu, tapering,
regeneracja, start + egzamin, zapisy „jutro o 12:00”), statystyki plan/wykonanie, ICS oraz synchronizację Google
(brak duplikatów, zmiany w obie strony, usunięcia, kalendarze tylko do odczytu, konflikty, partie operacji).

## Kolejne etapy

- Przypomnienia push (Web Push) – obecnie przypomnienia trafiają do Google Calendar.
- Gmail (opcjonalnie, osobna zgoda `gmail.readonly`) – propozycje wydarzeń z e-maili z akceptacją.
- Bezpośrednie połączenie ze Stravą (od czerwca 2026 wymaga płatnej subskrypcji Strava).
