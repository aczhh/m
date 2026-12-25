-- 008: checkout atomik. Satu panggilan RPC = satu transaksi.
-- Item dikelompokkan per warung; harga selalu diambil dari menu_items.price.

create or replace function public.place_order(p_table_id bigint, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_count_input integer;
  v_count_valid integer;
  v_stall record;
  v_order_id bigint;
  v_total integer;
  v_result jsonb := '[]'::jsonb;
begin
  if v_user is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  if p_table_id is null or not exists (
    select 1 from public.tables where id = p_table_id and is_active = 1
  ) then
    raise exception 'table not active' using errcode = '22023';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'empty cart' using errcode = '22023';
  end if;

  with input as (
    select x.menu_item_id, sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(menu_item_id bigint, quantity integer)
    group by x.menu_item_id
  )
  select count(*) into v_count_input from input;

  with input as (
    select x.menu_item_id, sum(x.quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(menu_item_id bigint, quantity integer)
    group by x.menu_item_id
  )
  select count(*) into v_count_valid
  from input i
  join public.menu_items mi on mi.id = i.menu_item_id
  where i.quantity > 0 and mi.is_available = 1;

  if v_count_valid <> v_count_input then
    raise exception 'invalid or unavailable menu item' using errcode = '22023';
  end if;

  for v_stall in
    with input as (
      select x.menu_item_id, sum(x.quantity)::integer as quantity
      from jsonb_to_recordset(p_items) as x(menu_item_id bigint, quantity integer)
      group by x.menu_item_id
    )
    select distinct mi.stall_id
    from input i
    join public.menu_items mi on mi.id = i.menu_item_id
    order by mi.stall_id
  loop
    insert into public.orders (user_id, table_id, status)
    values (v_user, p_table_id, 'pending')
    returning id into v_order_id;

    with input as (
      select x.menu_item_id, sum(x.quantity)::integer as quantity
      from jsonb_to_recordset(p_items) as x(menu_item_id bigint, quantity integer)
      group by x.menu_item_id
    )
    insert into public.order_items (order_id, menu_item_id, quantity, unit_price, status)
    select v_order_id, mi.id, i.quantity, mi.price, 'pending'
    from input i
    join public.menu_items mi on mi.id = i.menu_item_id
    where mi.stall_id = v_stall.stall_id;

    select coalesce(sum(quantity * unit_price), 0)
      into v_total
      from public.order_items
     where order_id = v_order_id;

    insert into public.payments (order_id, method, status, amount)
    values (v_order_id, 'qris', 'pending', v_total);

    v_result := v_result || jsonb_build_object(
      'order_id', v_order_id,
      'stall_id', v_stall.stall_id,
      'total', v_total
    );
  end loop;

  return v_result;
end;
$$;

revoke all on function public.place_order(bigint, jsonb) from public;
grant execute on function public.place_order(bigint, jsonb) to authenticated;
