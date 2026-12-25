-- 011: kunci tabel checkout agar insert hanya bisa lewat RPC place_order (SECURITY DEFINER)
-- dan update dari client tidak bisa mengubah harga/nominal (unit_price, quantity, amount).

-- 1. Hapus policy INSERT langsung dari client pada tabel transaksi.
drop policy if exists "Customer inserts own order" on public.orders;
drop policy if exists "Customer inserts items into own order" on public.order_items;
drop policy if exists "Customer creates pending payment" on public.payments;

-- 2. Cabut hak INSERT langsung dari client (place_order berjalan dengan SECURITY DEFINER).
revoke insert on public.orders, public.order_items, public.payments from public, anon, authenticated;

-- 3. Batasi hak UPDATE hanya pada kolom status / paid_at agar unit_price, quantity, dan amount terkunci.
revoke update on public.orders, public.order_items, public.payments from public, anon, authenticated;
grant update (status) on public.orders to authenticated;
grant update (status) on public.order_items to authenticated;
grant update (status, paid_at) on public.payments to authenticated;
