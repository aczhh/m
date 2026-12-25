-- 003: kolom aset warung + rapikan relasi menu_items.stall_id.

alter table public.stalls add column if not exists image_path text;
alter table public.stalls add column if not exists qris_image_path text;

-- Sebelumnya stall_id tidak punya foreign key sama sekali.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'menu_items_stall_id_fkey' and conrelid = 'public.menu_items'::regclass
  ) then
    alter table public.menu_items
      add constraint menu_items_stall_id_fkey
      foreign key (stall_id) references public.stalls(id) on delete cascade;
  end if;
end $$;

create index if not exists menu_items_stall_id_idx on public.menu_items (stall_id);
create index if not exists orders_user_id_idx on public.orders (user_id);
create index if not exists orders_table_id_idx on public.orders (table_id);
create index if not exists order_items_order_id_idx on public.order_items (order_id);
create index if not exists order_items_menu_item_id_idx on public.order_items (menu_item_id);
