-- 身分證字號／居留證號欄位升級（非破壞性，不會刪除既有資料）
-- 請在 Supabase SQL Editor 執行一次。
alter table public.customers
  add column if not exists national_id text null;

comment on column public.customers.national_id is
  '客戶身分證字號或居留證號；敏感個資，僅限資料擁有者依 RLS 存取。';

create index if not exists customers_owner_national_id_idx
  on public.customers(owner_id, national_id)
  where national_id is not null;
