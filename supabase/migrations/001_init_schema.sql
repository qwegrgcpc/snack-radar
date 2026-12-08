-- 1. Enum 定義
create type public.household_role as enum ('owner', 'member');
create type public.item_status as enum ('active', 'consumed', 'discarded');

-- 2. 家庭群組表（Phase 1 自動建立預設單人群組，Phase 2 啟用邀請碼共享）
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default '我的零食櫃',
  invite_code text not null unique default substring(replace(gen_random_uuid()::text, '-', '') from 1 for 8),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 3. 群組成員關聯表
create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.household_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- 4. 核心食物／零食庫存表（以 household_id 作為歸屬單位）
create table public.items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  name text not null,
  category text not null default 'snack',
  storage_zone text not null default 'snack_cabinet', -- Phase 2 可擴充 fridge / freezer / pantry
  quantity numeric not null default 1,
  unit text not null default '包',
  price integer,
  expiry_date date not null,
  opened_at timestamptz,
  opened_shelf_life_days integer,
  image_url text,
  notes text,
  status public.item_status not null default 'active',
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 常用查詢索引
create index idx_household_members_user on public.household_members (user_id);
create index idx_items_household_status on public.items (household_id, status);

-- 5. RLS 輔助函式（使用 SECURITY DEFINER 避免 household_members 自我查詢遞迴）
create or replace function public.is_household_member(target_household_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members
    where household_id = target_household_id
      and user_id = auth.uid()
  );
$$;

-- 6. 啟用 RLS 與權限規則
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.items enable row level security;

create policy "Members can view their households"
  on public.households for select
  using (public.is_household_member(id));

create policy "Owners can update their households"
  on public.households for update
  using (created_by = auth.uid());

create policy "Members can view household member list"
  on public.household_members for select
  using (public.is_household_member(household_id));

create policy "Household members can manage items"
  on public.items for all
  using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

-- 7. 新用戶註冊時自動建立預設群組 Trigger
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  new_household_id uuid;
begin
  insert into public.households (name, created_by)
  values ('我的零食櫃', new.id)
  returning id into new_household_id;

  insert into public.household_members (household_id, user_id, role)
  values (new_household_id, new.id, 'owner');

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 8. items 更新時間自動維護 Trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger trg_items_updated_at
  before update on public.items
  for each row execute function public.set_updated_at();