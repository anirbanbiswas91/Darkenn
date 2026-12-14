create table if not exists public.players (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null,
  created_at timestamptz not null default now(),
  constraint players_nickname_format
    check (nickname ~ '^[A-Za-z0-9]{4,15}$')
);

create unique index if not exists players_nickname_lower_unique
  on public.players (lower(nickname));

alter table public.players enable row level security;

revoke all on table public.players from anon;
revoke all on table public.players from authenticated;

grant select, insert on table public.players to authenticated;

drop policy if exists "Players can read their own profile" on public.players;
create policy "Players can read their own profile"
  on public.players
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Players can create their own profile" on public.players;
create policy "Players can create their own profile"
  on public.players
  for insert
  to authenticated
  with check (user_id = auth.uid());
