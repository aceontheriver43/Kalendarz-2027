-- Dane początkowe NIE są wstawiane do bazy SQL.
-- Aplikacja tworzy je automatycznie przy pierwszym uruchomieniu (src/lib/seed.ts + src/lib/generators.ts):
--   * harmonogram pracy pon–pt 7:30–15:30 na cały rok, bez świąt ustawowych,
--   * plan treningowy wt/czw 10 km, nd 15 km,
--   * pełny harmonogram MBA (semestry I–III),
--   * zawody 2027 i lista biegów Korony Półmaratonów Polskich 2027,
--   * cele roczne.
-- Po zalogowaniu dane są zapisywane w tabeli public.user_data.
select 1;
