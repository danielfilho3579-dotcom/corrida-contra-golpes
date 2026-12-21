-- Corrida contra golpes — plataforma fase 1 (Supabase)
-- Rode este arquivo inteiro no SQL Editor do seu projeto Supabase
-- (Dashboard > SQL Editor > New query > colar > Run). Pode rodar de novo:
-- tudo é "if not exists" / "drop policy if exists".
--
-- Desenho:
-- * Login é do Supabase Auth (auth.users): e-mail/senha e Google.
-- * public.profiles é o espelho público do usuário (nome/e-mail).
-- * public.games guarda os jogos de cada apresentador.
-- * public.challenges guarda os desafios de cada jogo (config em JSONB,
--   no formato dos templates: quiz, tap-errors, drag-box, classify...).
-- * O servidor Node acessa com a SERVICE ROLE KEY (ignora RLS) e garante
--   o isolamento por dono no código. As políticas abaixo protegem o acesso
--   direto com chave anon/autenticado: cada um só enxerga o que é seu.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Perfis
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  name       text not null default '',
  email      text not null default '',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Jogos
-- ---------------------------------------------------------------------------
create table if not exists public.games (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  title       text not null default 'Novo jogo',
  description text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists games_owner_idx on public.games (owner_id, updated_at desc);

-- ---------------------------------------------------------------------------
-- Desafios (um por linha; position = ordem dentro do jogo)
-- ---------------------------------------------------------------------------
create table if not exists public.challenges (
  id          uuid primary key default gen_random_uuid(),
  game_id     uuid not null references public.games (id) on delete cascade,
  position    integer not null default 0,
  type        text not null check (type in
                ('quiz','truefalse','tap-errors','drag-box','classify','actions','type-answer')),
  title       text not null default 'Sem título',
  instruction text not null default '',
  duration    integer not null default 45 check (duration between 5 and 300),
  points      integer not null default 100 check (points between 0 and 1000),
  explanation text not null default '',
  config      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists challenges_game_idx on public.challenges (game_id, position);

-- ---------------------------------------------------------------------------
-- RLS: ligado em tudo. Service role ignora; anon/autenticado só o próprio.
-- ---------------------------------------------------------------------------
alter table public.profiles   enable row level security;
alter table public.games      enable row level security;
alter table public.challenges enable row level security;

drop policy if exists "perfil próprio" on public.profiles;
create policy "perfil próprio" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "jogos do dono" on public.games;
create policy "jogos do dono" on public.games
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "desafios do dono do jogo" on public.challenges;
create policy "desafios do dono do jogo" on public.challenges
  for all using (
    exists (select 1 from public.games g
            where g.id = challenges.game_id and g.owner_id = auth.uid())
  ) with check (
    exists (select 1 from public.games g
            where g.id = challenges.game_id and g.owner_id = auth.uid())
  );
