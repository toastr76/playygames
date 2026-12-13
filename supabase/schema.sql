-- =====================================================================
-- Pass & Play Spielebox · optionale zentrale Statistik für den Online-Modus
--
-- Im Supabase-Dashboard unter "SQL Editor" ausführen. Ohne diese Tabellen funktioniert der
-- Online-Modus trotzdem (Realtime braucht keine Tabellen); Siege werden dann nur lokal gezählt.
--
-- Zugriff: offen für die Gruppe, d. h. jeder mit dem anon-Key der App darf lesen und Ergebnisse
-- eintragen. Löschen und nachträgliches Ändern von Ergebnissen ist nicht erlaubt.
-- Gedacht für Freundeskreise, nicht für öffentliche Ranglisten mit Betrugsschutz.
-- Das Skript kann gefahrlos mehrfach ausgeführt werden.
-- =====================================================================

create table if not exists public.profiles (
  id          text primary key check (char_length(id) between 3 and 64),
  name        text not null check (char_length(name) between 1 and 14),
  color       text not null default 'red',
  avatar      text not null default 'cat',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.match_results (
  id               bigint generated always as identity primary key,
  match_key        text not null unique check (char_length(match_key) between 3 and 80),
  game_id          text not null check (char_length(game_id) between 1 and 32),
  room_code        text check (room_code is null or char_length(room_code) = 4),
  winner_ids       text[] not null default '{}',
  participant_ids  text[] not null check (cardinality(participant_ids) between 1 and 8),
  played_at        timestamptz not null default now(),
  created_at       timestamptz not null default now()
);

create index if not exists match_results_played_at_idx on public.match_results (played_at);
create index if not exists match_results_game_idx on public.match_results (game_id);

alter table public.profiles enable row level security;
alter table public.match_results enable row level security;

-- profiles: lesen, anlegen und aktualisieren (Name/Farbe/Figur ändern sich), nicht löschen
drop policy if exists "profiles_select_group" on public.profiles;
create policy "profiles_select_group" on public.profiles
  for select to anon, authenticated using (true);

drop policy if exists "profiles_insert_group" on public.profiles;
create policy "profiles_insert_group" on public.profiles
  for insert to anon, authenticated with check (true);

drop policy if exists "profiles_update_group" on public.profiles;
create policy "profiles_update_group" on public.profiles
  for update to anon, authenticated using (true) with check (true);

-- match_results: lesen und eintragen, keine Änderungen oder Löschungen
drop policy if exists "match_results_select_group" on public.match_results;
create policy "match_results_select_group" on public.match_results
  for select to anon, authenticated using (true);

drop policy if exists "match_results_insert_group" on public.match_results;
create policy "match_results_insert_group" on public.match_results
  for insert to anon, authenticated with check (true);

grant select, insert, update on public.profiles to anon, authenticated;
grant select, insert on public.match_results to anon, authenticated;
