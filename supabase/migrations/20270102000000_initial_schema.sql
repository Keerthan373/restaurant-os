create extension if not exists pgcrypto;
create table public.restaurants (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null, slug text not null unique, currency text not null default 'INR', created_at timestamptz not null default now()
);
create table public.restaurant_tables (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 label text not null, active boolean not null default true, created_at timestamptz not null default now(), unique(restaurant_id,label)
);
create table public.menu_categories (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 name text not null, sort_order int not null default 0
);
create table public.menu_items (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 category_id uuid references public.menu_categories(id) on delete set null, name text not null, description text not null default '',
 price numeric(10,2) not null check(price>=0), image_url text, available boolean not null default true, created_at timestamptz not null default now()
);
create table public.orders (
 id uuid primary key default gen_random_uuid(), restaurant_id uuid not null references public.restaurants(id) on delete cascade,
 table_id uuid references public.restaurant_tables(id) on delete set null, order_number bigint generated always as identity,
 status text not null default 'received' check(status in ('received','accepted','preparing','ready','served','cancelled')),
 customer_note text not null default '', subtotal numeric(10,2) not null check(subtotal>=0),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 menu_item_id uuid references public.menu_items(id) on delete set null, item_name text not null,
 unit_price numeric(10,2) not null check(unit_price>=0), quantity int not null check(quantity between 1 and 50)
);
create table public.payments (
 id uuid primary key default gen_random_uuid(), order_id uuid not null unique references public.orders(id) on delete cascade,
 method text not null check(method in ('cash','upi','online')), status text not null default 'pending' check(status in ('pending','paid','failed','refunded')),
 amount numeric(10,2) not null check(amount>=0), reference text, updated_at timestamptz not null default now()
);
create index orders_restaurant_created_idx on public.orders(restaurant_id,created_at desc);
create index order_items_order_idx on public.order_items(order_id);
create index menu_items_restaurant_available_idx on public.menu_items(restaurant_id,available);

alter table public.restaurants enable row level security;
alter table public.restaurant_tables enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;

create policy "owners manage restaurants" on public.restaurants for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy "anon reads restaurants" on public.restaurants for select to anon using(true);
create policy "owners manage tables" on public.restaurant_tables for all to authenticated using(exists(select 1 from public.restaurants r where r.id=restaurant_id and r.owner_id=(select auth.uid()))) with check(exists(select 1 from public.restaurants r where r.id=restaurant_id and r.owner_id=(select auth.uid())));
create policy "anon reads active tables" on public.restaurant_tables for select to anon using(active=true);
create policy "owners manage categories" on public.menu_categories for all to authenticated using(exists(select 1 from public.restaurants r where r.id=restaurant_id and r.owner_id=(select auth.uid()))) with check(exists(select 1 from public.restaurants r where r.id=restaurant_id and r.owner_id=(select auth.uid())));
create policy "anon reads categories" on public.menu_categories for select to anon using(true);
create policy "owners manage menu" on public.menu_items for all to authenticated using(exists(select 1 from public.restaurants r where r.id=restaurant_id and r.owner_id=(select auth.uid()))) with check(exists(select 1 from public.restaurants r where r.id=restaurant_id and r.owner_id=(select auth.uid())));
create policy "anon reads available menu" on public.menu_items for select to anon using(available=true);
create policy "owners manage orders" on public.orders for all to authenticated using(exists(select 1 from public.restaurants r where r.id=restaurant_id and r.owner_id=(select auth.uid()))) with check(exists(select 1 from public.restaurants r where r.id=restaurant_id and r.owner_id=(select auth.uid())));
create policy "owners manage order items" on public.order_items for all to authenticated using(exists(select 1 from public.orders o join public.restaurants r on r.id=o.restaurant_id where o.id=order_id and r.owner_id=(select auth.uid()))) with check(exists(select 1 from public.orders o join public.restaurants r on r.id=o.restaurant_id where o.id=order_id and r.owner_id=(select auth.uid())));
create policy "owners manage payments" on public.payments for all to authenticated using(exists(select 1 from public.orders o join public.restaurants r on r.id=o.restaurant_id where o.id=order_id and r.owner_id=(select auth.uid()))) with check(exists(select 1 from public.orders o join public.restaurants r on r.id=o.restaurant_id where o.id=order_id and r.owner_id=(select auth.uid())));

revoke all on public.restaurants,public.restaurant_tables,public.menu_categories,public.menu_items,public.orders,public.order_items,public.payments from anon,authenticated;
grant select on public.restaurants,public.restaurant_tables,public.menu_categories,public.menu_items to anon;
grant select,insert,update,delete on public.restaurants,public.restaurant_tables,public.menu_categories,public.menu_items,public.orders,public.order_items,public.payments to authenticated;

create or replace function public.place_order(p_restaurant_slug text,p_table_id uuid,p_items jsonb,p_note text default '',p_payment_method text default 'cash')
returns uuid language plpgsql security definer set search_path='' as $$
declare v_restaurant_id uuid; v_order_id uuid; v_subtotal numeric(10,2):=0; v_item jsonb; v_menu public.menu_items%rowtype; v_qty int;
begin
 if p_payment_method not in ('cash','upi','online') then raise exception 'Invalid payment method'; end if;
 select id into v_restaurant_id from public.restaurants where slug=p_restaurant_slug;
 if v_restaurant_id is null then raise exception 'Restaurant not found'; end if;
 if not exists(select 1 from public.restaurant_tables where id=p_table_id and restaurant_id=v_restaurant_id and active=true) then raise exception 'Invalid table'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 then raise exception 'Cart is empty'; end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
  v_qty:=(v_item->>'quantity')::int;
  if v_qty<1 or v_qty>50 then raise exception 'Invalid quantity'; end if;
  select * into v_menu from public.menu_items where id=(v_item->>'menu_item_id')::uuid and restaurant_id=v_restaurant_id and available=true;
  if not found then raise exception 'An item is no longer available'; end if;
  v_subtotal:=v_subtotal+(v_menu.price*v_qty);
 end loop;
 insert into public.orders(restaurant_id,table_id,customer_note,subtotal) values(v_restaurant_id,p_table_id,left(coalesce(p_note,''),500),v_subtotal) returning id into v_order_id;
 for v_item in select value from jsonb_array_elements(p_items) loop
  v_qty:=(v_item->>'quantity')::int;
  select * into v_menu from public.menu_items where id=(v_item->>'menu_item_id')::uuid and restaurant_id=v_restaurant_id and available=true;
  insert into public.order_items(order_id,menu_item_id,item_name,unit_price,quantity) values(v_order_id,v_menu.id,v_menu.name,v_menu.price,v_qty);
 end loop;
 insert into public.payments(order_id,method,status,amount) values(v_order_id,p_payment_method,'pending',v_subtotal);
 return v_order_id;
end; $$;
revoke all on function public.place_order(text,uuid,jsonb,text,text) from public;
grant execute on function public.place_order(text,uuid,jsonb,text,text) to anon,authenticated;
