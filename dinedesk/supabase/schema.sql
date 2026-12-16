-- Run once in the SQL Editor of a NEW Supabase project
create table restaurants (id uuid primary key default gen_random_uuid(), name text not null, created timestamptz not null default now());
create table members (user_id uuid primary key references auth.users on delete cascade, restaurant_id uuid not null references restaurants on delete cascade);
create table state (restaurant_id uuid primary key references restaurants on delete cascade, version int not null, data jsonb not null);
create table public_menu (restaurant_id uuid primary key references restaurants on delete cascade, data jsonb not null);
create table incoming (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references restaurants on delete cascade,
  created timestamptz not null default now(),
  table_no text not null check (length(table_no) <= 10),
  items jsonb not null check (pg_column_size(items) < 4000)
);

-- The signed-in user's restaurant
create function my_rid() returns uuid language sql stable security definer set search_path = public
as $$ select restaurant_id from members where user_id = auth.uid() $$;
create function my_restaurant() returns json language sql stable security definer set search_path = public
as $$ select json_build_object('id', id, 'name', name) from restaurants where id = my_rid() $$;
-- Customers can read one menu, only if they have its id
create function get_menu(rid uuid) returns jsonb language sql stable security definer set search_path = public
as $$ select data from public_menu where restaurant_id = rid $$;

-- Platform owner only: link a login to a new restaurant
create function add_restaurant(owner_email text, restaurant_name text) returns uuid language plpgsql security definer set search_path = public
as $$
declare uid uuid; rid uuid;
begin
  select id into uid from auth.users where email = lower(owner_email);
  if uid is null then raise exception 'Create this user under Authentication first'; end if;
  insert into restaurants (name) values (restaurant_name) returning id into rid;
  insert into members values (uid, rid);
  return rid;
end $$;
revoke execute on function add_restaurant(text, text) from public, anon, authenticated;

alter table restaurants enable row level security;
alter table members enable row level security;
alter table state enable row level security;
alter table public_menu enable row level security;
alter table incoming enable row level security;

-- Every restaurant sees only its own rows
create policy own_state on state for all to authenticated using (restaurant_id = my_rid()) with check (restaurant_id = my_rid());
create policy own_menu on public_menu for all to authenticated using (restaurant_id = my_rid()) with check (restaurant_id = my_rid());
create policy place_order on incoming for insert to anon, authenticated with check (true);
create policy read_orders on incoming for select to authenticated using (restaurant_id = my_rid());
create policy delete_orders on incoming for delete to authenticated using (restaurant_id = my_rid());

grant select, insert, update on state, public_menu to authenticated;
grant insert on incoming to anon, authenticated;
grant select, delete on incoming to authenticated;
