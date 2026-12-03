-- Hisaab Wise redesign (Dec 2026) – ADDITIVE ONLY. Safe to run more than once.
-- Nothing existing is renamed, removed or rewritten; old rows keep working (new columns are empty).
-- Run in Supabase → SQL Editor.

-- 1. Payment method + note on transactions (optional; empty on old rows = "Not set")
alter table public.expenses add column if not exists payment_method text;
alter table public.incomes  add column if not exists payment_method text;
alter table public.loans    add column if not exists payment_method text;
alter table public.expenses add column if not exists note text;
alter table public.incomes  add column if not exists note text;
alter table public.loans    add column if not exists note text;

do $$
declare t text;
begin
  foreach t in array array['expenses', 'incomes', 'loans'] loop
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_payment_method_len');
    execute format('alter table public.%I add constraint %I check (payment_method is null or char_length(payment_method) between 1 and 40)', t, t || '_payment_method_len');
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_note_len');
    execute format('alter table public.%I add constraint %I check (note is null or char_length(note) <= 200)', t, t || '_note_len');
  end loop;
end $$;

-- 2. Savings goals
create table if not exists public.goals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  icon        text not null default 'target' check (char_length(icon) <= 30),
  color       text not null default '#2480B0' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  target      numeric(14, 2) not null check (target > 0),
  target_date date,
  created_at  timestamptz not null default now(),
  constraint goals_id_user_key unique (id, user_id)
);

create table if not exists public.goal_contributions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id    uuid not null,
  amount     numeric(14, 2) not null check (amount <> 0), -- negative = money taken out
  added_on   date not null default current_date,
  created_at timestamptz not null default now(),
  constraint goal_contrib_goal_fkey foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);
create index if not exists goals_user_idx on public.goals (user_id);
create index if not exists goal_contrib_user_goal_idx on public.goal_contributions (user_id, goal_id);

-- Same owner-only security as the existing tables
alter table public.goals enable row level security;
alter table public.goal_contributions enable row level security;
drop policy if exists "owner_all" on public.goals;
create policy "owner_all" on public.goals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "owner_all" on public.goal_contributions;
create policy "owner_all" on public.goal_contributions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.goals, public.goal_contributions from anon;
grant select, insert, update, delete on public.goals, public.goal_contributions to authenticated;

-- Refresh the API's view of the schema so the app sees the new columns/tables straight away
notify pgrst, 'reload schema';
