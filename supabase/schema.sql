create table if not exists public.monster_vault_collections (
  user_id uuid primary key references auth.users (id) on delete cascade,
  collection jsonb not null default '{}'::jsonb,
  custom_products jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.monster_vault_collections
  add column if not exists custom_products jsonb not null default '[]'::jsonb;

alter table public.monster_vault_collections enable row level security;

revoke all on public.monster_vault_collections from anon;
grant select, insert, update, delete on public.monster_vault_collections to authenticated;

drop policy if exists "Users can read their own Monster Vault collection"
  on public.monster_vault_collections;
create policy "Users can read their own Monster Vault collection"
  on public.monster_vault_collections for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own Monster Vault collection"
  on public.monster_vault_collections;
create policy "Users can create their own Monster Vault collection"
  on public.monster_vault_collections for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own Monster Vault collection"
  on public.monster_vault_collections;
create policy "Users can update their own Monster Vault collection"
  on public.monster_vault_collections for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own Monster Vault collection"
  on public.monster_vault_collections;
create policy "Users can delete their own Monster Vault collection"
  on public.monster_vault_collections for delete
  to authenticated
  using ((select auth.uid()) = user_id);
