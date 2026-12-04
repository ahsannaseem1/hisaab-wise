-- Income categories (Salary, Freelance, Business …) – run once in Supabase:
-- Dashboard → SQL Editor → New query → paste → Run. Safe to run more than once.
-- Until it has been run the app keeps working; income categories are just not available.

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
