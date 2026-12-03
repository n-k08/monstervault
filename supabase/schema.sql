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

create or replace function public.is_monster_vault_admin()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select lower(coalesce((select auth.jwt() ->> 'email'), '')) =
    'nithishnithishsnk08@gmail.com';
$$;

revoke all on function public.is_monster_vault_admin() from public;
grant execute on function public.is_monster_vault_admin() to authenticated;

create table if not exists public.monster_vault_catalogue_products (
  id text primary key,
  product jsonb not null,
  is_deleted boolean not null default false,
  is_hidden boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.monster_vault_catalogue_products
  add column if not exists is_hidden boolean not null default false;

alter table public.monster_vault_catalogue_products enable row level security;

revoke all on public.monster_vault_catalogue_products from anon, authenticated;
grant select on public.monster_vault_catalogue_products to anon, authenticated;
grant insert, update on public.monster_vault_catalogue_products to authenticated;

drop policy if exists "Anyone can read Monster Vault catalogue products"
  on public.monster_vault_catalogue_products;
create policy "Anyone can read Monster Vault catalogue products"
  on public.monster_vault_catalogue_products for select
  to anon, authenticated
  using (true);

drop policy if exists "Monster Vault admins can add catalogue products"
  on public.monster_vault_catalogue_products;
create policy "Monster Vault admins can add catalogue products"
  on public.monster_vault_catalogue_products for insert
  to authenticated
  with check ((select public.is_monster_vault_admin()));

drop policy if exists "Monster Vault admins can update catalogue products"
  on public.monster_vault_catalogue_products;
create policy "Monster Vault admins can update catalogue products"
  on public.monster_vault_catalogue_products for update
  to authenticated
  using ((select public.is_monster_vault_admin()))
  with check ((select public.is_monster_vault_admin()));

create table if not exists public.monster_vault_catalogue_images (
  id text primary key,
  filename text not null,
  mime_type text not null,
  size bigint not null check (size >= 0),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  imported_at timestamptz not null,
  relative_path text,
  storage_path text not null unique,
  is_deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.monster_vault_catalogue_images enable row level security;
revoke all on public.monster_vault_catalogue_images from anon, authenticated;
grant select on public.monster_vault_catalogue_images to anon, authenticated;
grant insert, update on public.monster_vault_catalogue_images to authenticated;

drop policy if exists "Anyone can read Monster Vault catalogue images"
  on public.monster_vault_catalogue_images;
create policy "Anyone can read Monster Vault catalogue images"
  on public.monster_vault_catalogue_images for select
  to anon, authenticated
  using (true);

drop policy if exists "Monster Vault admins can add catalogue images"
  on public.monster_vault_catalogue_images;
create policy "Monster Vault admins can add catalogue images"
  on public.monster_vault_catalogue_images for insert
  to authenticated
  with check ((select public.is_monster_vault_admin()));

drop policy if exists "Monster Vault admins can update catalogue images"
  on public.monster_vault_catalogue_images;
create policy "Monster Vault admins can update catalogue images"
  on public.monster_vault_catalogue_images for update
  to authenticated
  using ((select public.is_monster_vault_admin()))
  with check ((select public.is_monster_vault_admin()));

create table if not exists public.monster_vault_product_images (
  product_id text primary key,
  primary_image_id text,
  alternate_image_ids jsonb not null default '[]'::jsonb
    check (jsonb_typeof(alternate_image_ids) = 'array'),
  is_deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.monster_vault_product_images enable row level security;
revoke all on public.monster_vault_product_images from anon, authenticated;
grant select on public.monster_vault_product_images to anon, authenticated;
grant insert, update on public.monster_vault_product_images to authenticated;

drop policy if exists "Anyone can read Monster Vault product images"
  on public.monster_vault_product_images;
create policy "Anyone can read Monster Vault product images"
  on public.monster_vault_product_images for select
  to anon, authenticated
  using (true);

drop policy if exists "Monster Vault admins can add product images"
  on public.monster_vault_product_images;
create policy "Monster Vault admins can add product images"
  on public.monster_vault_product_images for insert
  to authenticated
  with check ((select public.is_monster_vault_admin()));

drop policy if exists "Monster Vault admins can update product images"
  on public.monster_vault_product_images;
create policy "Monster Vault admins can update product images"
  on public.monster_vault_product_images for update
  to authenticated
  using ((select public.is_monster_vault_admin()))
  with check ((select public.is_monster_vault_admin()));

create table if not exists public.monster_vault_catalogue_updates (
  id bigint generated by default as identity primary key,
  entity_type text not null check (entity_type in ('flavour', 'image', 'image assignment')),
  entity_id text not null,
  action text not null,
  old_data jsonb,
  new_data jsonb,
  actor_id uuid,
  created_at timestamptz not null default now()
);

create index if not exists monster_vault_catalogue_updates_created_at_idx
  on public.monster_vault_catalogue_updates (created_at desc);

alter table public.monster_vault_catalogue_updates enable row level security;
revoke all on public.monster_vault_catalogue_updates from anon, authenticated;
grant select on public.monster_vault_catalogue_updates to anon, authenticated;

drop policy if exists "Anyone can read Monster Vault catalogue updates"
  on public.monster_vault_catalogue_updates;
create policy "Anyone can read Monster Vault catalogue updates"
  on public.monster_vault_catalogue_updates for select
  to anon, authenticated
  using (true);

create or replace function public.capture_monster_vault_catalogue_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_snapshot jsonb;
  new_snapshot jsonb;
  record_data jsonb;
  entity_kind text;
  entity_key text;
  event_action text;
begin
  entity_kind := case tg_table_name
    when 'monster_vault_catalogue_products' then 'flavour'
    when 'monster_vault_catalogue_images' then 'image'
    else 'image assignment'
  end;

  if tg_op = 'DELETE' then
    old_snapshot := to_jsonb(old);
    record_data := old_snapshot;
    event_action := 'deleted';
  elsif tg_op = 'INSERT' then
    new_snapshot := to_jsonb(new);
    record_data := new_snapshot;
    event_action := 'added';
    if entity_kind = 'flavour' then
      if coalesce((new_snapshot ->> 'is_deleted')::boolean, false) then
        event_action := 'deleted';
      elsif coalesce((new_snapshot ->> 'is_hidden')::boolean, false) then
        event_action := 'hidden';
      end if;
    elsif entity_kind = 'image' and coalesce((new_snapshot ->> 'is_deleted')::boolean, false) then
      event_action := 'deleted';
    elsif entity_kind = 'image assignment'
      and coalesce(new_snapshot ->> 'primary_image_id', '') = ''
      and jsonb_array_length(coalesce(new_snapshot -> 'alternate_image_ids', '[]'::jsonb)) = 0 then
      event_action := 'unassigned';
    end if;
  else
    old_snapshot := to_jsonb(old);
    new_snapshot := to_jsonb(new);
    record_data := new_snapshot;
    event_action := 'updated';
    if entity_kind = 'flavour' then
      if coalesce((new_snapshot ->> 'is_deleted')::boolean, false)
        and not coalesce((old_snapshot ->> 'is_deleted')::boolean, false) then
        event_action := 'deleted';
      elsif coalesce((new_snapshot ->> 'is_hidden')::boolean, false)
        and not coalesce((old_snapshot ->> 'is_hidden')::boolean, false) then
        event_action := 'hidden';
      elsif (
        not coalesce((new_snapshot ->> 'is_deleted')::boolean, false)
        and coalesce((old_snapshot ->> 'is_deleted')::boolean, false)
      ) or (
        not coalesce((new_snapshot ->> 'is_hidden')::boolean, false)
        and coalesce((old_snapshot ->> 'is_hidden')::boolean, false)
      ) then
        event_action := 'restored';
      end if;
    elsif entity_kind <> 'image assignment'
      and coalesce((new_snapshot ->> 'is_deleted')::boolean, false)
      and not coalesce((old_snapshot ->> 'is_deleted')::boolean, false) then
      event_action := 'deleted';
    elsif entity_kind <> 'image assignment'
      and not coalesce((new_snapshot ->> 'is_deleted')::boolean, false)
      and coalesce((old_snapshot ->> 'is_deleted')::boolean, false) then
      event_action := 'restored';
    elsif entity_kind = 'image assignment' then
      if coalesce((new_snapshot ->> 'is_deleted')::boolean, false)
        or (
          coalesce(new_snapshot ->> 'primary_image_id', '') = ''
          and jsonb_array_length(coalesce(new_snapshot -> 'alternate_image_ids', '[]'::jsonb)) = 0
        ) then
        event_action := 'unassigned';
      else
        event_action := 'assigned';
      end if;
    end if;
  end if;

  if entity_kind = 'image assignment' then
    entity_key := coalesce(record_data ->> 'product_id', '');
  else
    entity_key := coalesce(record_data ->> 'id', '');
  end if;

  insert into public.monster_vault_catalogue_updates (
    entity_type, entity_id, action, old_data, new_data, actor_id
  ) values (
    entity_kind, entity_key, event_action, old_snapshot, new_snapshot, auth.uid()
  );

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.capture_monster_vault_catalogue_update() from public;

drop trigger if exists monster_vault_products_history
  on public.monster_vault_catalogue_products;
create trigger monster_vault_products_history
  after insert or update or delete on public.monster_vault_catalogue_products
  for each row execute function public.capture_monster_vault_catalogue_update();

drop trigger if exists monster_vault_images_history
  on public.monster_vault_catalogue_images;
create trigger monster_vault_images_history
  after insert or update or delete on public.monster_vault_catalogue_images
  for each row execute function public.capture_monster_vault_catalogue_update();

drop trigger if exists monster_vault_product_images_history
  on public.monster_vault_product_images;
create trigger monster_vault_product_images_history
  after insert or update or delete on public.monster_vault_product_images
  for each row execute function public.capture_monster_vault_catalogue_update();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'monster-vault-shared-images',
  'monster-vault-shared-images',
  true,
  52428800,
  array['image/png', 'image/jpeg', 'image/webp', 'image/avif']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view Monster Vault shared images"
  on storage.objects;
create policy "Anyone can view Monster Vault shared images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'monster-vault-shared-images');

drop policy if exists "Monster Vault admins can upload shared images"
  on storage.objects;
create policy "Monster Vault admins can upload shared images"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'monster-vault-shared-images'
    and (select public.is_monster_vault_admin())
  );

drop policy if exists "Monster Vault admins can update shared images"
  on storage.objects;
create policy "Monster Vault admins can update shared images"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'monster-vault-shared-images'
    and (select public.is_monster_vault_admin())
  )
  with check (
    bucket_id = 'monster-vault-shared-images'
    and (select public.is_monster_vault_admin())
  );
