-- 002: orders.user_id harus uuid dan menunjuk auth.users(id).
-- Tabel orders dijamin kosong; kalau tidak, migrasi berhenti.

do $$
begin
  if exists (select 1 from public.orders) then
    raise exception 'orders tidak kosong: periksa manual sebelum mengubah tipe user_id';
  end if;
end $$;

alter table public.orders drop constraint if exists orders_user_id_fkey;
alter table public.orders alter column user_id type uuid using null::uuid;
alter table public.orders alter column user_id set not null;
alter table public.orders
  add constraint orders_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;
