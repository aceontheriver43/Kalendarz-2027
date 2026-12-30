# Wdrożenie MY LIFE krok po kroku

Ten przewodnik prowadzi Cię od zera do działającej aplikacji pod własnym adresem, z logowaniem Google,
danymi w chmurze i synchronizacją z Google Calendar. Nie wymaga programowania – tylko klikania w panelach
i kopiowania wartości. Wszystkie usługi mają darmowe plany wystarczające dla jednej osoby.

Czas: ok. 45–60 minut. Kolejność ma znaczenie.

> **Bez tych kroków aplikacja też działa** – lokalnie w przeglądarce (dane zapisują się trwale na tym urządzeniu).
> Chmura jest potrzebna, żeby mieć te same dane na telefonie i komputerze oraz do Google Calendar.

---

## Krok 1. GitHub – repozytorium kodu (5 min)

1. Załóż konto na <https://github.com> (jeśli nie masz).
2. Kliknij **New repository** → nazwa `my-life` → zaznacz **Private** → **Create repository**.
3. Wgraj kod (jedna z opcji):
   - **Bez terminala:** na stronie repozytorium kliknij **uploading an existing file**, przeciągnij całą zawartość
     rozpakowanego folderu `my-life` (bez folderów `node_modules` i `.next`) → **Commit changes**.
   - **Z terminalem:**
     ```bash
     cd my-life
     git init && git add . && git commit -m "MY LIFE – wersja początkowa"
     git branch -M main
     git remote add origin https://github.com/TWOJ_LOGIN/my-life.git
     git push -u origin main
     ```
4. Sprawdź, że w repozytorium **nie ma** pliku `.env.local` (jest w `.gitignore`).

## Krok 2. Vercel – pierwsze wdrożenie (5 min)

1. Wejdź na <https://vercel.com> → **Sign up** → **Continue with GitHub**.
2. **Add New… → Project** → wybierz repozytorium `my-life` → **Import** → **Deploy** (bez zmian w ustawieniach).
3. Po ok. 2 minutach dostaniesz adres, np. `https://my-life-abc.vercel.app`. **Zapisz go** – to `TWOJ_ADRES` w dalszych krokach.
4. Aplikacja już działa (w trybie „Tylko to urządzenie”).

## Krok 3. Supabase – baza danych (10 min)

1. Wejdź na <https://supabase.com> → **Start your project** → zaloguj się przez GitHub.
2. **New project**: nazwa `my-life`, ustaw silne hasło bazy (zapisz w menedżerze haseł), region **Central EU (Frankfurt)** → **Create**.
3. Gdy projekt się utworzy: menu **SQL Editor** → **New query** → wklej całą zawartość pliku
   `supabase/migrations/0001_init.sql` → **Run**. Powinno pojawić się „Success”.
4. **Project Settings → API** (lub **Connect**) – skopiuj:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - klucz **anon / publishable** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - klucz **service_role / secret** → `SUPABASE_SERVICE_ROLE_KEY` (**tajny!** nikomu go nie pokazuj)
5. **Authentication → URL Configuration**:
   - **Site URL:** `TWOJ_ADRES`
   - **Redirect URLs:** dodaj `TWOJ_ADRES/auth/callback` oraz `http://localhost:3000/auth/callback`

## Krok 4. Google Cloud Console – logowanie i Calendar API (15 min)

1. Wejdź na <https://console.cloud.google.com> (Twoje konto Google) → u góry **Select a project → New project** → nazwa `my-life` → **Create**.
2. **APIs & Services → Library** → wyszukaj **Google Calendar API** → **Enable**.
3. **Google Auth Platform** (dawniej „OAuth consent screen”) → **Get started**:
   - App name: `MY LIFE`, User support email: Twój e-mail → **Next**
   - Audience: **External** → **Next** → kontakt: Twój e-mail → **Create**
4. **Data Access → Add or remove scopes** → dodaj (wpisz w filtr „calendar”):
   - `.../auth/calendar.app.created`
   - `.../auth/calendar.calendarlist.readonly`
   - `.../auth/calendar.events.readonly`
   → **Update → Save**.
   *To minimalne uprawnienia: aplikacja może zmieniać tylko kalendarze „MY LIFE – …”, które sama utworzy;
   Twoje istniejące kalendarze może jedynie czytać.*
5. **Audience** → **Publish app** → **Confirm** (status „In production”).
   *Ważne: w trybie „Testing” Google wylogowuje integrację co 7 dni. Aplikacja nie musi przechodzić weryfikacji
   Google, bo korzystasz z niej sam – przy logowaniu zobaczysz ekran „Google hasn’t verified this app”:
   kliknij **Advanced → Go to MY LIFE (unsafe)**. To Twoja własna aplikacja.*
6. **Clients → Create client** → Application type: **Web application**, nazwa `MY LIFE web`:
   - **Authorized JavaScript origins:** `TWOJ_ADRES` oraz `http://localhost:3000`
   - **Authorized redirect URIs:**
     - `TWOJ_ADRES/api/google/callback`
     - `http://localhost:3000/api/google/callback`
     - `https://TWOJ_PROJEKT.supabase.co/auth/v1/callback` (adres z kroku 3.4 + `/auth/v1/callback`)
   → **Create**. Skopiuj **Client ID** → `GOOGLE_CLIENT_ID` i **Client secret** → `GOOGLE_CLIENT_SECRET`.
7. Wróć do Supabase: **Authentication → Sign In / Providers → Google** → włącz → wklej ten sam Client ID i Client Secret → **Save**.

## Krok 5. Klucz szyfrowania tokenów (1 min)

Potrzebujesz losowego klucza. Najprościej: w przeglądarce otwórz konsolę (F12 → Console) i wklej:

```js
btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
```

Wynik to `TOKEN_ENCRYPTION_KEY`.

## Krok 6. Zmienne środowiskowe w Vercel (5 min)

Vercel → projekt `my-life` → **Settings → Environment Variables** → dodaj (dla Production, Preview i Development):

| Nazwa | Wartość |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `TWOJ_ADRES` (bez `/` na końcu) |
| `NEXT_PUBLIC_SUPABASE_URL` | z kroku 3 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | z kroku 3 |
| `SUPABASE_SERVICE_ROLE_KEY` | z kroku 3 (tajny) |
| `GOOGLE_CLIENT_ID` | z kroku 4 |
| `GOOGLE_CLIENT_SECRET` | z kroku 4 (tajny) |
| `TOKEN_ENCRYPTION_KEY` | z kroku 5 (tajny, opcjonalny – bez niego klucz wyprowadzany z klucza serwisowego) |

Następnie **Deployments → ⋯ przy ostatnim → Redeploy**.

## Krok 7. Pierwsze uruchomienie

1. Otwórz `TWOJ_ADRES` na komputerze → **Ustawienia → Zaloguj przez Google**.
   Dane z przeglądarki trafią do chmury.
2. **Ustawienia → Google Calendar → Połącz Google Calendar** → zgoda Google.
3. Zaznacz kalendarze MY LIFE do utworzenia (np. odznacz „MY LIFE – Praca”, jeśli nie chcesz 250 bloków pracy w Google)
   i kalendarze do importu (np. główny) → **Zapisz wybór kalendarzy**.
4. **Pierwsza synchronizacja…** → sprawdź podgląd → **Potwierdzam**.
5. Na telefonie otwórz `TWOJ_ADRES`, zaloguj się tym samym kontem, a potem:
   - **iPhone (Safari):** Udostępnij → **Do ekranu początkowego**
   - **Android (Chrome):** ⋮ → **Dodaj do ekranu głównego / Zainstaluj aplikację**

## Import treningów z plików

1. Pobierz plik na komputerze:
   - **Strava:** strona aktywności na strava.com → **⋯** → **Export Original** (aplikacja mobilna Strava nie ma eksportu),
   - **Garmin Connect** (strona): aktywność → koło zębate → **Export File**. Pliku ZIP nie trzeba rozpakowywać.
2. W aplikacji: **Sport i treningi → Importuj treningi** → wybierz jeden lub wiele plików.
3. Sprawdź podgląd → **Zapisz wybrane**. Ponowny import tego samego biegu jest pomijany.

## Aktualizacja aplikacji

Każda zmiana w repozytorium GitHub (gałąź `main`) automatycznie wdraża nową wersję na Vercel.
- Bez terminala: edytuj plik w GitHub (ikona ołówka) → **Commit changes**.
- Z terminalem: `git pull`, zmiany, `npm test`, `git commit`, `git push`.
- Zmiany w bazie dodawaj jako kolejne pliki `supabase/migrations/000X_*.sql` i uruchamiaj w SQL Editor.

## Uruchomienie lokalne (opcjonalnie)

```bash
npm install
cp .env.example .env.local   # uzupełnij wartości albo zostaw puste (tryb lokalny)
npm run dev                  # http://localhost:3000
npm test                     # testy
```

## Bezpieczeństwo – co gdzie jest przechowywane

- Dane aplikacji: Supabase (`user_data`), dostęp tylko dla Ciebie (Row Level Security).
- Tokeny Google: zaszyfrowane AES-256-GCM, w tabeli bez dostępu z przeglądarki; tylko serwer z kluczem serwisowym.
- Klucze tajne: wyłącznie w zmiennych środowiskowych Vercel – nigdy w repozytorium ani w kodzie przeglądarki.
- Odłączenie Google: Ustawienia → Rozłącz (token zostaje unieważniony w Google). Dodatkowo: <https://myaccount.google.com/permissions>.
- Eksport/usunięcie danych: Ustawienia → Dane. Całkowite usunięcie konta: Supabase → Authentication → Users → usuń użytkownika (dane usuną się kaskadowo).

## Rozwiązywanie problemów

| Problem | Rozwiązanie |
|---|---|
| „redirect_uri_mismatch” | Adres w Google Cloud (krok 4.6) musi być identyczny z `TWOJ_ADRES/api/google/callback`. |
| Po logowaniu wraca na stronę bez sesji | Sprawdź Redirect URLs w Supabase (krok 3.5). |
| „Połącz konto ponownie” | Token wygasł lub odebrano dostęp – kliknij **Połącz ponownie**. Upewnij się, że aplikacja jest „In production” (krok 4.5). |
| Brak zmian z Google | Synchronizacja automatyczna działa co 10 min, gdy aplikacja jest otwarta; użyj **Synchronizuj teraz**. |
