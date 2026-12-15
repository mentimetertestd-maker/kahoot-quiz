-- Kahoot!-style Live Quiz Schema & RLS Policies

create extension if not exists "pgcrypto";

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  order_index integer not null,
  type text not null check (type in ('multiple_choice', 'ox', 'type_answer', 'poll')),
  prompt text not null,
  image_url text,
  options jsonb not null, -- string[] (4 items for multiple_choice/poll, ['O','X'] for ox, accepted answers for type_answer)
  correct_index integer not null,
  time_limit_sec integer not null check (time_limit_sec in (10, 20, 30, 60)),
  points integer not null check (points in (0, 1000, 2000))
);

create table if not exists public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  pin text not null unique,
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  status text not null default 'lobby' check (status in ('lobby', 'question', 'reveal', 'leaderboard', 'finished')),
  current_question_index integer not null default 0,
  question_started_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  nickname text not null,
  score integer not null default 0,
  joined_at timestamptz not null default now()
);

create table if not exists public.answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  selected_index integer not null,
  response_time_ms integer not null,
  points_awarded integer not null default 0,
  created_at timestamptz not null default now(),
  unique (session_id, question_id, participant_id)
);

-- Enable Row Level Security
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.game_sessions enable row level security;
alter table public.participants enable row level security;
alter table public.answers enable row level security;

-- MVP Public Policies (anon read/write for frictionless live play without auth)
create policy "Public read quizzes" on public.quizzes for select using (true);
create policy "Public insert quizzes" on public.quizzes for insert with check (true);
create policy "Public update quizzes" on public.quizzes for update using (true);
create policy "Public delete quizzes" on public.quizzes for delete using (true);

create policy "Public read questions" on public.questions for select using (true);
create policy "Public insert questions" on public.questions for insert with check (true);
create policy "Public update questions" on public.questions for update using (true);
create policy "Public delete questions" on public.questions for delete using (true);

create policy "Public read game_sessions" on public.game_sessions for select using (true);
create policy "Public insert game_sessions" on public.game_sessions for insert with check (true);
create policy "Public update game_sessions" on public.game_sessions for update using (true);

create policy "Public read participants" on public.participants for select using (true);
create policy "Public insert participants" on public.participants for insert with check (true);
create policy "Public update participants" on public.participants for update using (true);

create policy "Public read answers" on public.answers for select using (true);
create policy "Public insert answers" on public.answers for insert with check (true);
