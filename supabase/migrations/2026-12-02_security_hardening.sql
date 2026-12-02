-- HisaabWise – security & data-integrity hardening (2026-12-02)
-- Run once in Supabase: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to run more than once. Does not delete or change any of your data.

begin;

-- 1. Category names are unique per user regardless of capitals ("Food" = "food").
create unique index if not exists categories_user_lower_name_idx
  on public.categories (user_id, lower(name));

-- 2. An expense may only point at a category owned by the SAME user.
--    (Before, the database only checked that the category existed – for anyone.)
--    (Drop the foreign keys first – the new one depends on the unique key below.)
alter table public.expenses drop constraint if exists expenses_category_id_fkey;
alter table public.expenses drop constraint if exists expenses_category_owner_fkey;
alter table public.categories drop constraint if exists categories_id_user_key;
alter table public.categories add constraint categories_id_user_key unique (id, user_id);
alter table public.expenses add constraint expenses_category_owner_fkey
  foreign key (category_id, user_id) references public.categories (id, user_id) on delete cascade;

-- 3. Only safe values in fields that the app puts into styles / icon lookups.
alter table public.categories drop constraint if exists categories_color_hex;
alter table public.categories add constraint categories_color_hex check (color ~ '^#[0-9a-fA-F]{6}$');
alter table public.categories drop constraint if exists categories_icon_safe;
alter table public.categories add constraint categories_icon_safe check (icon ~ '^[a-z0-9-]{1,30}$');
alter table public.categories drop constraint if exists categories_name_trimmed;
alter table public.categories add constraint categories_name_trimmed check (name = btrim(name));

-- 4. Titles can't be just spaces.
alter table public.expenses drop constraint if exists expenses_title_not_blank;
alter table public.expenses add constraint expenses_title_not_blank check (btrim(title) <> '');
alter table public.incomes  drop constraint if exists incomes_title_not_blank;
alter table public.incomes  add constraint incomes_title_not_blank check (btrim(title) <> '');
alter table public.loans    drop constraint if exists loans_title_not_blank;
alter table public.loans    add constraint loans_title_not_blank check (btrim(title) <> '');

-- 5. The "month" column must always match the entry's date (monthly totals depend on it).
alter table public.expenses drop constraint if exists expenses_month_matches_date;
alter table public.expenses add constraint expenses_month_matches_date check (month = to_char(spent_on, 'YYYY-MM'));
alter table public.incomes  drop constraint if exists incomes_month_matches_date;
alter table public.incomes  add constraint incomes_month_matches_date check (month = to_char(received_on, 'YYYY-MM'));
alter table public.loans    drop constraint if exists loans_month_matches_date;
alter table public.loans    add constraint loans_month_matches_date check (month = to_char(due_on, 'YYYY-MM'));

-- 6. Index for the category foreign key (fast cascades when a category is deleted).
create index if not exists expenses_category_idx on public.expenses (category_id);

commit;
