-- HisaabWise – Supabase schema
-- Run this once in Supabase: Dashboard → SQL Editor → New query → paste → Run.

create extension if not exists pgcrypto;

-- ───────────── Categories ─────────────
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40) constraint categories_name_trimmed check (name = btrim(name)),
  color       text not null default '#2a78d6' constraint categories_color_hex check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon        text not null default 'wallet' constraint categories_icon_safe check (icon ~ '^[a-z0-9-]{1,30}$'),
  budget      numeric(14, 2) check (budget is null or budget >= 0),
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  unique (user_id, name),
  constraint categories_id_user_key unique (id, user_id)
);
-- Names are unique per user regardless of capitals ("Food" = "food").
create unique index if not exists categories_user_lower_name_idx on public.categories (user_id, lower(name));

-- ───────────── Expenses ─────────────
create table if not exists public.expenses (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category_id  uuid not null,
  month        text not null check (month ~ '^\d{4}-\d{2}$'),
  title        text not null check (char_length(title) between 1 and 120) constraint expenses_title_not_blank check (btrim(title) <> ''),
  amount       numeric(14, 2) not null check (amount >= 0),
  spent_on     date not null default current_date,
  created_at   timestamptz not null default now(),
  -- the category must belong to the same user as the expense
  constraint expenses_category_owner_fkey foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade,
  constraint expenses_month_matches_date check (month = to_char(spent_on, 'YYYY-MM'))
);
create index if not exists expenses_category_idx on public.expenses (category_id);
create index if not exists expenses_user_month_idx on public.expenses (user_id, month);

-- ───────────── Income ─────────────
create table if not exists public.incomes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month        text not null check (month ~ '^\d{4}-\d{2}$'),
  title        text not null check (char_length(title) between 1 and 120) constraint incomes_title_not_blank check (btrim(title) <> ''),
  amount       numeric(14, 2) not null check (amount >= 0),
  received_on  date not null default current_date,
  created_at   timestamptz not null default now(),
  constraint incomes_month_matches_date check (month = to_char(received_on, 'YYYY-MM'))
);
create index if not exists incomes_user_month_idx on public.incomes (user_id, month);

-- ───────────── Loans ─────────────
create table if not exists public.loans (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month       text not null check (month ~ '^\d{4}-\d{2}$'),
  title       text not null check (char_length(title) between 1 and 120) constraint loans_title_not_blank check (btrim(title) <> ''),
  amount      numeric(14, 2) not null check (amount >= 0),
  status      text not null default 'pending' check (status in ('paid', 'pending')),
  due_on      date not null default current_date,
  created_at  timestamptz not null default now(),
  constraint loans_month_matches_date check (month = to_char(due_on, 'YYYY-MM'))
);
create index if not exists loans_user_month_idx on public.loans (user_id, month);

-- ───────────── Row Level Security ─────────────
-- Every row is visible / editable ONLY by the user who owns it.
alter table public.categories enable row level security;
alter table public.expenses   enable row level security;
alter table public.incomes    enable row level security;
alter table public.loans      enable row level security;

do $$
declare t text;
begin
  foreach t in array array['categories', 'expenses', 'incomes', 'loans'] loop
    execute format('drop policy if exists "owner_all" on public.%I', t);
    execute format(
      'create policy "owner_all" on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- ───────────── API access ─────────────
-- Only signed-in users can reach these tables (RLS above still limits them to their own rows).
-- Anonymous visitors get nothing.
revoke all on public.categories, public.expenses, public.incomes, public.loans from anon;
grant select, insert, update, delete on public.categories, public.expenses, public.incomes, public.loans to authenticated;

-- ───────────── Redesign (Dec 2026): payment methods, notes, savings goals ─────────────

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


-- ───────────── Income categories (2026-12-05) ─────────────
-- Same as supabase/migrations/2026-12-05_income_categories.sql

-- 1) A category is for expenses or for income
alter table public.categories add column if not exists kind text not null default 'expense';
alter table public.categories drop constraint if exists categories_kind_check;
alter table public.categories add constraint categories_kind_check check (kind in ('expense', 'income'));

-- 2) Names are unique per user *within* expenses / within income ("Gift" can be both)
alter table public.categories drop constraint if exists categories_user_id_name_key;
drop index if exists public.categories_user_lower_name_idx;
create unique index if not exists categories_user_kind_lower_name_idx on public.categories (user_id, kind, lower(name));

-- 3) An income can have a category (optional). Deleting the category keeps the income, uncategorised.
alter table public.incomes add column if not exists category_id uuid;
alter table public.incomes drop constraint if exists incomes_category_owner_fkey;
alter table public.incomes add constraint incomes_category_owner_fkey
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete set null (category_id);
create index if not exists incomes_category_idx on public.incomes (category_id);

-- 4) Expenses may only use expense categories, incomes only income categories
create or replace function public.check_category_kind() returns trigger language plpgsql security invoker set search_path = '' as $$
declare want text := case when tg_table_name = 'incomes' then 'income' else 'expense' end;
begin
  if new.category_id is not null and not exists (
    select 1 from public.categories c where c.id = new.category_id and c.user_id = new.user_id and c.kind = want
  ) then
    raise exception 'category must be an % category', want using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists expenses_category_kind on public.expenses;
create trigger expenses_category_kind before insert or update of category_id on public.expenses
  for each row execute function public.check_category_kind();
drop trigger if exists incomes_category_kind on public.incomes;
create trigger incomes_category_kind before insert or update of category_id on public.incomes
  for each row execute function public.check_category_kind();
