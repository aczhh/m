-- 006: kosongkan data seed (warung, menu, pesanan) dan hapus tabel user legacy.
-- Meja TIDAK dihapus: 10 meja adalah fasilitas kantin, bukan seed warung.

begin;

delete from public.order_items;
delete from public.payments;
delete from public.orders;
delete from public.menu_items;
delete from public.stalls;

alter sequence public.order_items_id_seq restart with 1;
alter sequence public.orders_id_seq restart with 1;
alter sequence public.payments_id_seq restart with 1;
alter sequence public.menu_items_id_seq restart with 1;
alter sequence public.stalls_id_seq restart with 1;

commit;

-- Setelah 001 mengganti trigger handle_new_user, tidak ada lagi yang menulis ke tabel ini.
drop table if exists public.users cascade;
