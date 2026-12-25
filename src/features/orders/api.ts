import { supabase } from "@/shared/lib/supabase";
import { getStallAssetUrl } from "@/features/stalls/assets";
import type {
  OrderDetail,
  OrderItemDetail,
  OrderSummary,
  PaymentDetail,
} from "@/shared/types/db";

/**
 * Select bertingkat: order → item → menu → warung, plus pembayaran.
 * RLS yang menentukan baris mana yang terlihat (customer: order miliknya,
 * owner: order yang memuat menu warungnya).
 */
const ORDER_SELECT = [
  "id",
  "user_id",
  "table_id",
  "created_at",
  "status",
  "tables!orders_table_id_fkey(table_number)",
  "order_items!order_items_order_id_fkey(id,menu_item_id,quantity,unit_price,notes,status,menu_items!order_items_menu_item_id_fkey(name,stall_id,stalls!menu_items_stall_id_fkey(name,qris_image_path)))",
  "payments!payments_order_id_fkey(id,order_id,method,status,amount,provider_reference,paid_at)",
].join(",");

type RawOrderItem = {
  id: number;
  menu_item_id: number;
  quantity: number;
  unit_price: number;
  notes: string | null;
  status: string;
  menu_items: {
    name: string;
    stall_id: number;
    stalls: { name: string; qris_image_path: string | null } | null;
  } | null;
};

type RawOrder = {
  id: number;
  user_id: string;
  table_id: number;
  created_at: string;
  status: string;
  tables: { table_number: number } | null;
  order_items: RawOrderItem[] | null;
  /**
   * PostgREST mengembalikan objek (bukan array) bila `payments.order_id`
   * punya unique constraint; normalisasi keduanya.
   */
  payments: PaymentDetail | PaymentDetail[] | null;
};

type RawOrderSummary = {
  order_id: number;
  stall_id: number;
  total: number;
};

function raise(error: { message: string } | null, fallback: string): void {
  if (error) {
    throw new Error(error.message || fallback);
  }
}

function mapItem(orderId: number, raw: RawOrderItem): OrderItemDetail {
  return {
    id: raw.id,
    orderId,
    menuItemId: raw.menu_item_id,
    menuName: raw.menu_items?.name ?? "Menu",
    stallId: raw.menu_items?.stall_id ?? 0,
    stallName: raw.menu_items?.stalls?.name ?? "Warung",
    quantity: raw.quantity,
    unitPrice: raw.unit_price,
    notes: raw.notes,
    status: raw.status,
  };
}

function normalizePayment(
  raw: PaymentDetail | PaymentDetail[] | null,
): PaymentDetail | null {
  if (Array.isArray(raw)) return raw[0] ?? null;
  return raw ?? null;
}

function mapOrder(raw: RawOrder): OrderDetail {
  const items = (raw.order_items ?? []).map((item) =>
    mapItem(raw.id, item),
  );
  const total = items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0,
  );

  // Satu order hanya berisi menu dari satu warung, jadi QRIS bisa diambil dari
  // item pertama yang punya path.
  const qrisPath =
    (raw.order_items ?? [])
      .map((item) => item.menu_items?.stalls?.qris_image_path)
      .find((path): path is string => Boolean(path)) ?? null;

  return {
    id: raw.id,
    userId: raw.user_id,
    tableId: raw.table_id,
    tableNumber: raw.tables?.table_number ?? 0,
    createdAt: raw.created_at,
    status: raw.status,
    items,
    payment: normalizePayment(raw.payments),
    stallQrisImageUrl: getStallAssetUrl(qrisPath),
    total,
  };
}

async function listOrders(): Promise<OrderDetail[]> {
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_SELECT)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(100);

  raise(error, "Gagal memuat pesanan.");
  return ((data ?? []) as unknown as RawOrder[]).map(mapOrder);
}

/** Pesanan milik customer yang sedang login. */
export async function listMyOrders(): Promise<OrderDetail[]> {
  return listOrders();
}

/**
 * Pesanan yang memuat menu milik owner yang sedang login. RLS pada
 * `order_items` otomatis menyaring item warung lain.
 */
export async function listOwnerOrders(): Promise<OrderDetail[]> {
  return listOrders();
}

/**
 * Checkout atomik lewat RPC. Harga diambil dari database, bukan dari keranjang,
 * dan satu order dibuat per warung.
 */
export async function placeOrder(
  tableId: number,
  items: { menuItemId: number; quantity: number }[],
): Promise<OrderSummary[]> {
  const payload = items
    .filter((item) => item.quantity > 0)
    .map((item) => ({
      menu_item_id: item.menuItemId,
      quantity: item.quantity,
    }));

  if (payload.length === 0) {
    throw new Error("Keranjang masih kosong.");
  }

  const { data, error } = await supabase.rpc("place_order", {
    p_table_id: tableId,
    p_items: payload,
  });

  raise(error, "Pesanan gagal dikirim. Coba lagi.");
  return ((data ?? []) as RawOrderSummary[]).map((row) => ({
    orderId: row.order_id,
    stallId: row.stall_id,
    total: row.total,
  }));
}

/** Customer menandai satu item sudah diterima. Policy hanya mengizinkan `delivered`. */
export async function markItemDelivered(itemId: number): Promise<void> {
  const { data, error } = await supabase
    .from("order_items")
    .update({ status: "delivered" })
    .eq("id", itemId)
    .select("id, status")
    .maybeSingle();

  raise(error, "Status pesanan gagal diperbarui.");
  if (!data) {
    throw new Error("Item pesanan tidak ditemukan atau bukan milik akun ini.");
  }
}

/** Owner mengonfirmasi pembayaran QRIS sudah diterima. */
export async function confirmPayment(paymentId: number): Promise<void> {
  const { data, error } = await supabase
    .from("payments")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("id", paymentId)
    .select("id, status")
    .maybeSingle();

  raise(error, "Pembayaran gagal dikonfirmasi.");
  if (!data) {
    throw new Error("Pembayaran tidak ditemukan atau bukan milik warung ini.");
  }
}
