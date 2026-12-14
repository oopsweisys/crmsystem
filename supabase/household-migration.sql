-- 家庭歸戶功能升級（不刪除既有客戶資料）
-- 在 Supabase SQL Editor 執行一次。既有客戶預設保持未歸戶。
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.customers
  add column if not exists household_id uuid null references public.households(id) on delete set null,
  add column if not exists family_relation text null
    check (family_relation is null or family_relation in ('戶長','配偶','子女','父母','兄弟姊妹','其他'));

create index if not exists households_owner_created_idx on public.households(owner_id, created_at desc);
create index if not exists customers_household_idx on public.customers(household_id);

drop trigger if exists households_set_updated_at on public.households;
create trigger households_set_updated_at before update on public.households
for each row execute function public.set_updated_at();

alter table public.households enable row level security;

drop policy if exists "households_select_own" on public.households;
drop policy if exists "households_insert_own" on public.households;
drop policy if exists "households_update_own" on public.households;
drop policy if exists "households_delete_own" on public.households;

create policy "households_select_own" on public.households
for select to authenticated using (owner_id = (select auth.uid()));
create policy "households_insert_own" on public.households
for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "households_update_own" on public.households
for update to authenticated using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));
create policy "households_delete_own" on public.households
for delete to authenticated using (owner_id = (select auth.uid()));

-- 防止把其他登入者的家庭戶指定給自己的客戶。
drop policy if exists "customers_insert_own" on public.customers;
drop policy if exists "customers_update_own" on public.customers;
create policy "customers_insert_own" on public.customers
for insert to authenticated with check (
  owner_id = (select auth.uid()) and
  (household_id is null or exists (
    select 1 from public.households h where h.id = household_id and h.owner_id = (select auth.uid())
  ))
);
create policy "customers_update_own" on public.customers
for update to authenticated using (owner_id = (select auth.uid()))
with check (
  owner_id = (select auth.uid()) and
  (household_id is null or exists (
    select 1 from public.households h where h.id = household_id and h.owner_id = (select auth.uid())
  ))
);

grant select, insert, update, delete on public.households to authenticated;
