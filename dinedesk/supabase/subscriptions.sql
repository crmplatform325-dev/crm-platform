-- Run once, AFTER schema.sql. Existing data is kept; current restaurants get 30 days.
alter table restaurants
  add column email text, add column phone text, add column plan text not null default 'Monthly',
  add column fee numeric not null default 0 check (fee >= 0),
  add column paid_until date not null default current_date + 30,
  add column active boolean not null default true;
update restaurants r set email = u.email from members m join auth.users u on u.id = m.user_id where m.restaurant_id = r.id;
drop function add_restaurant(text, text);

create table platform_owners (user_id uuid primary key references auth.users on delete cascade);
alter table platform_owners enable row level security;
create function is_owner() returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from platform_owners where user_id = auth.uid()) $$;

create function is_live(rid uuid) returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from restaurants where id = rid and active and paid_until >= (now() at time zone 'Asia/Kolkata')::date) $$;

-- Expired or suspended restaurants lose access to their data, menu and ordering
create or replace function my_rid() returns uuid language sql stable security definer set search_path = public
as $$ select restaurant_id from members where user_id = auth.uid() and is_live(restaurant_id) $$;
create or replace function my_restaurant() returns json language sql stable security definer set search_path = public
as $$ select json_build_object('id', r.id, 'name', r.name, 'live', is_live(r.id))
from members m join restaurants r on r.id = m.restaurant_id where m.user_id = auth.uid() $$;
create or replace function get_menu(rid uuid) returns jsonb language sql stable security definer set search_path = public
as $$ select data from public_menu where restaurant_id = rid and is_live(rid) $$;
drop policy place_order on incoming;
create policy place_order on incoming for insert to anon, authenticated with check (is_live(restaurant_id));

create policy owner_restaurants on restaurants for all to authenticated using (is_owner()) with check (is_owner());
grant select, update on restaurants to authenticated;
grant all on restaurants, members, platform_owners to service_role;
