-- MY LIFE – Personal Dashboard: schemat bazy (Supabase / PostgreSQL)
-- Uruchom w Supabase: SQL Editor -> New query -> wklej całość -> Run.

-- 1. Dane aplikacji użytkownika (jeden dokument JSON na osobę: wydarzenia, zawody, zadania, cele, ustawienia).
--    Prosty i tani model dla jednego użytkownika; synchronizacja łączy zmiany po polu updatedAt.
create table if not exists public.user_data (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.user_data enable row level security;

drop policy if exists "user_data: własne dane - odczyt" on public.user_data;
drop policy if exists "user_data: własne dane - zapis" on public.user_data;
drop policy if exists "user_data: własne dane - zmiana" on public.user_data;
drop policy if exists "user_data: własne dane - usunięcie" on public.user_data;

create policy "user_data: własne dane - odczyt"    on public.user_data for select using (auth.uid() = user_id);
create policy "user_data: własne dane - zapis"     on public.user_data for insert with check (auth.uid() = user_id);
create policy "user_data: własne dane - zmiana"    on public.user_data for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "user_data: własne dane - usunięcie" on public.user_data for delete using (auth.uid() = user_id);

-- 2. Tokeny Google (zaszyfrowane AES-256-GCM po stronie serwera).
--    RLS włączone BEZ polityk => niedostępne z przeglądarki; tylko klucz serwisowy (serwer) ma dostęp.
create table if not exists public.google_tokens (
  user_id           uuid primary key references auth.users(id) on delete cascade,
  refresh_token_enc text not null,
  scope             text,
  email             text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
alter table public.google_tokens enable row level security;

-- 3. Stan synchronizacji Google Calendar (mapowanie kalendarzy, syncTokeny, historia konfliktów).
create table if not exists public.google_sync (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  state      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.google_sync enable row level security;
drop policy if exists "google_sync: odczyt własnego stanu" on public.google_sync;
create policy "google_sync: odczyt własnego stanu" on public.google_sync for select using (auth.uid() = user_id);

-- 4. Uprawnienia API (RLS i tak ogranicza wiersze do właściciela).
grant select, insert, update, delete on public.user_data to authenticated;
grant select on public.google_sync to authenticated;
grant all on public.user_data, public.google_sync, public.google_tokens to service_role;
revoke all on public.user_data, public.google_sync from anon;
revoke all on public.google_tokens from anon, authenticated;
