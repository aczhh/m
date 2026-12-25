/**
 * Tipe baris tabel Supabase (snake_case, persis seperti kolom database).
 * Dipakai oleh lapisan `features/<domain>/api.ts` agar hasil query bertipe.
 */

export type UserRole = "owner" | "customer";

export type ProfileRow = {
  id: string;
  username: string | null;
  role: UserRole;
  expo_push_token?: string | null;
  created_at: string;
  updated_at: string;
};

export type StallRow = {
  id: number;
  owner_id: string;
  name: string;
  image_path: string | null;
  qris_image_path: string | null;
};

export type MenuItemRow = {
  id: number;
  stall_id: number;
  name: string;
  price: number;
  image_uri: string | null;
  is_available: number;
};

export type TableRow = {
  id: number;
  table_number: number;
  qr_identifier: string;
  is_active: number;
};

/** Meja yang dipilih customer setelah scan QR. */
export type SelectedTable = {
  id: number;
  tableNumber: number;
  qrIdentifier: string;
};

export type OrderRow = {
  id: number;
  user_id: string;
  table_id: number;
  created_at: string;
  status: string;
};

export type OrderItemRow = {
  id: number;
  order_id: number;
  menu_item_id: number;
  quantity: number;
  unit_price: number;
  notes: string | null;
  status: string;
};

export type PaymentRow = {
  id: number;
  order_id: number;
  method: string;
  status: string;
  amount: number;
  provider_reference: string | null;
  paid_at: string | null;
};

/** Ringkasan yang dikembalikan RPC `` (satu baris per warung). */
export type OrderSummary = {
  orderId: number;
  stallId: number;
  total: number;
};

export type OrderItemDetail = {
  id: number;
  orderId: number;
  menuItemId: number;
  menuName: string;
  stallId: number;
  stallName: string;
  quantity: number;
  unitPrice: number;
  notes: string | null;
  status: string;
};

export type PaymentDetail = {
  id: number;
  orderId: number;
  method: string;
  status: string;
  amount: number;
  providerReference: string | null;
  paidAt: string | null;
};

export type OrderDetail = {
  id: number;
  userId: string;
  tableId: number;
  tableNumber: number;
  createdAt: string;
  status: string;
  items: OrderItemDetail[];
  payment: PaymentDetail | null;
  /** Gambar QRIS warung pemilik order ini (null bila owner belum unggah). */
  stallQrisImageUrl: string | null;
  total: number;
};

/**
 * Tipe domain untuk UI. Semua id dikonversi ke string supaya aman dipakai
 * sebagai parameter route dan key React.
 */

export type Warung = {
  id: string;
  name: string;
  imageUrl?: string;
  qrisImageUrl?: string;
};

export type OwnerWarung = {
  warungId: string;
  namaWarung: string;
};

export type MenuItem = {
  id: string;
  name: string;
  price: number;
  gambar?: string;
};

export type MenuItemInput = {
  name: string;
  price: number;
  gambar?: string;
};

export type CartItem = {
  id: string;
  name: string;
  price: number;
  qty: number;
  warungId: string;
  warung: string;
};
