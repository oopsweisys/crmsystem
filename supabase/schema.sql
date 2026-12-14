-- 客戶資料管理系統 Phase 1
-- 在 Supabase Dashboard > SQL Editor 執行。
-- 本資料庫採「每個登入使用者只能存取自己的資料」。
-- 不建立全域管理員，也不提供跨使用者查詢政策。

create extension if not exists pgcrypto;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  phone text,
  date_of_birth date,
  occupation text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bank_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  bank_name text,
  account_identifier text, -- 僅建議記錄末四碼或識別名稱，非完整帳號
  status text not null default '未處理' check (status in ('未處理','處理中','已完成')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(customer_id)
);

create table if not exists public.app_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  app_name text,
  account_identifier text, -- 不存密碼；可記錄遮罩帳號或識別名稱
  status text not null default '未處理' check (status in ('未處理','處理中','已完成')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(customer_id)
);

create index if not exists customers_owner_created_idx on public.customers(owner_id, created_at desc);
create index if not exists bank_records_owner_customer_idx on public.bank_records(owner_id, customer_id);
create index if not exists app_records_owner_customer_idx on public.app_records(owner_id, customer_id);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists customers_set_updated_at on public.customers;
create trigger customers_set_updated_at before update on public.customers
for each row execute function public.set_updated_at();

drop trigger if exists bank_records_set_updated_at on public.bank_records;
create trigger bank_records_set_updated_at before update on public.bank_records
for each row execute function public.set_updated_at();

drop trigger if exists app_records_set_updated_at on public.app_records;
create trigger app_records_set_updated_at before update on public.app_records
for each row execute function public.set_updated_at();

alter table public.customers enable row level security;
alter table public.bank_records enable row level security;
alter table public.app_records enable row level security;

-- 清除同名舊政策，讓 SQL 可重複執行
drop policy if exists "customers_select_own" on public.customers;
drop policy if exists "customers_insert_own" on public.customers;
drop policy if exists "customers_update_own" on public.customers;
drop policy if exists "customers_delete_own" on public.customers;

create policy "customers_select_own" on public.customers
for select to authenticated using (owner_id = (select auth.uid()));

create policy "customers_insert_own" on public.customers
for insert to authenticated with check (owner_id = (select auth.uid()));

create policy "customers_update_own" on public.customers
for update to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));

create policy "customers_delete_own" on public.customers
for delete to authenticated using (owner_id = (select auth.uid()));

drop policy if exists "bank_records_select_own" on public.bank_records;
drop policy if exists "bank_records_insert_own" on public.bank_records;
drop policy if exists "bank_records_update_own" on public.bank_records;
drop policy if exists "bank_records_delete_own" on public.bank_records;

create policy "bank_records_select_own" on public.bank_records
for select to authenticated using (
  owner_id = (select auth.uid()) and
  exists (select 1 from public.customers c where c.id = customer_id and c.owner_id = (select auth.uid()))
);
create policy "bank_records_insert_own" on public.bank_records
for insert to authenticated with check (
  owner_id = (select auth.uid()) and
  exists (select 1 from public.customers c where c.id = customer_id and c.owner_id = (select auth.uid()))
);
create policy "bank_records_update_own" on public.bank_records
for update to authenticated
using (
  owner_id = (select auth.uid()) and
  exists (select 1 from public.customers c where c.id = customer_id and c.owner_id = (select auth.uid()))
)
with check (
  owner_id = (select auth.uid()) and
  exists (select 1 from public.customers c where c.id = customer_id and c.owner_id = (select auth.uid()))
);
create policy "bank_records_delete_own" on public.bank_records
for delete to authenticated using (
  owner_id = (select auth.uid()) and
  exists (select 1 from public.customers c where c.id = customer_id and c.owner_id = (select auth.uid()))
);

drop policy if exists "app_records_select_own" on public.app_records;
drop policy if exists "app_records_insert_own" on public.app_records;
drop policy if exists "app_records_update_own" on public.app_records;
drop policy if exists "app_records_delete_own" on public.app_records;

create policy "app_records_select_own" on public.app_records
for select to authenticated using (
  owner_id = (select auth.uid()) and
  exists (select 1 from public.customers c where c.id = customer_id and c.owner_id = (select auth.uid()))
);
create policy "app_records_insert_own" on public.app_records
for insert to authenticated with check (
  owner_id = (select auth.uid()) and
  exists (select 1 from public.customers c where c.id = customer_id and c.owner_id = (select auth.uid()))
);
create policy "app_records_update_own" on public.app_records
for update to authenticated
using (
  owner_id = (select auth.uid()) and
  exists (select 1 from public.customers c where c.id = customer_id and c.owner_id = (select auth.uid()))
)
with check (
  owner_id = (select auth.uid()) and
  exists (select 1 from public.customers c where c.id = customer_id and c.owner_id = (select auth.uid()))
);
create policy "app_records_delete_own" on public.app_records
for delete to authenticated using (
  owner_id = (select auth.uid()) and
  exists (select 1 from public.customers c where c.id = customer_id and c.owner_id = (select auth.uid()))
);

-- 確保 API 角色可使用資料表；RLS 仍會逐列限制資料。
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.customers to authenticated;
grant select, insert, update, delete on public.bank_records to authenticated;
grant select, insert, update, delete on public.app_records to authenticated;

-- 注意：不要建立 anon 的資料存取政策，也不要將 service_role key 放進前端。
