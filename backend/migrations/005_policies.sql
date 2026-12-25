-- 005: akses meja, pesanan, item, dan pembayaran.
-- Fungsi SECURITY DEFINER memutus rekursi RLS antar tabel.

create or replace function public.owner_has_order(p_order_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.order_items oi
    join public.menu_items mi on mi.id = oi.menu_item_id
    join public.stalls s on s.id = mi.stall_id
    where oi.order_id = p_order_id and s.owner_id = auth.uid()
  );
$$;

create or replace function public.owner_owns_menu_item(p_menu_item_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.menu_items mi
    join public.stalls s on s.id = mi.stall_id
    where mi.id = p_menu_item_id and s.owner_id = auth.uid()
  );
$$;

create or replace function public.customer_owns_order(p_order_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order_id and o.user_id = auth.uid()
  );
$$;

revoke all on function public.owner_has_order(bigint) from public;
revoke all on function public.owner_owns_menu_item(bigint) from public;
revoke all on function public.customer_owns_order(bigint) from public;
grant execute on function public.owner_has_order(bigint) to authenticated;
grant execute on function public.owner_owns_menu_item(bigint) to authenticated;
grant execute on function public.customer_owns_order(bigint) to authenticated;

-- Hak tabel (policy tetap pembatas baris).
grant select on public.tables to anon, authenticated;
revoke insert, update, delete on public.tables from anon, authenticated;

grant select, insert, update on public.orders to authenticated;
grant select, insert, update on public.order_items to authenticated;
grant select, insert, update on public.payments to authenticated;
revoke all on public.orders from anon;
revoke all on public.order_items from anon;
revoke all on public.payments from anon;

-- Meja: dibaca publik untuk scan QR dan cetak.
drop policy if exists "Public can read tables" on public.tables;
create policy "Public can read tables" on public.tables
  for select using (true);

-- Orders.
drop policy if exists "Customer reads own orders" on public.orders;
drop policy if exists "Customer inserts own order" on public.orders;
drop policy if exists "Customer updates own order" on public.orders;
drop policy if exists "Owner updates their orders" on public.orders;

create policy "Customer reads own orders" on public.orders
  for select using (user_id = auth.uid() or public.owner_has_order(id));

create policy "Customer inserts own order" on public.orders
  for insert with check (user_id = auth.uid());

create policy "Customer updates own order" on public.orders
  for update using (user_id = auth.uid())
  with check (user_id = auth.uid() and status in ('pending', 'cancelled'));

create policy "Owner updates their orders" on public.orders
  for update using (public.owner_has_order(id))
  with check (public.owner_has_order(id));

-- Order items.
drop policy if exists "Read items of own or own-stall orders" on public.order_items;
drop policy if exists "Customer inserts items into own order" on public.order_items;
drop policy if exists "Customer marks item delivered" on public.order_items;
drop policy if exists "Owner updates item status" on public.order_items;

create policy "Read items of own or own-stall orders" on public.order_items
  for select using (
    public.customer_owns_order(order_id) or public.owner_owns_menu_item(menu_item_id)
  );

create policy "Customer inserts items into own order" on public.order_items
  for insert with check (public.customer_owns_order(order_id));

create policy "Customer marks item delivered" on public.order_items
  for update using (public.customer_owns_order(order_id))
  with check (public.customer_owns_order(order_id) and status = 'delivered');

create policy "Owner updates item status" on public.order_items
  for update using (public.owner_owns_menu_item(menu_item_id))
  with check (public.owner_owns_menu_item(menu_item_id));

-- Payments.
drop policy if exists "Read payments of own or own-stall orders" on public.payments;
drop policy if exists "Customer creates pending payment" on public.payments;
drop policy if exists "Owner confirms payment" on public.payments;

create policy "Read payments of own or own-stall orders" on public.payments
  for select using (
    public.customer_owns_order(order_id) or public.owner_has_order(order_id)
  );

create policy "Customer creates pending payment" on public.payments
  for insert with check (
    public.customer_owns_order(order_id) and status = 'pending'
  );

create policy "Owner confirms payment" on public.payments
  for update using (public.owner_has_order(order_id))
  with check (public.owner_has_order(order_id));
