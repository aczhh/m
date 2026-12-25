import { supabase } from "@/shared/lib/supabase";
import type { MenuItemInput, MenuItemRow } from "@/shared/types/db";

const MENU_COLUMNS = "id, stall_id, name, price, image_uri, is_available";

function raise(error: { message: string } | null, fallback: string): void {
  if (error) {
    throw new Error(error.message || fallback);
  }
}

export async function listAvailableMenuItems(): Promise<MenuItemRow[]> {
  const { data, error } = await supabase
    .from("menu_items")
    .select(MENU_COLUMNS)
    .eq("is_available", 1)
    .order("stall_id", { ascending: true })
    .order("id", { ascending: true });

  raise(error, "Gagal memuat daftar menu.");
  return (data ?? []) as MenuItemRow[];
}

export async function listMenuByStall(stallId: number): Promise<MenuItemRow[]> {
  const { data, error } = await supabase
    .from("menu_items")
    .select(MENU_COLUMNS)
    .eq("stall_id", stallId)
    .order("id", { ascending: true });

  raise(error, "Gagal memuat menu warung.");
  return (data ?? []) as MenuItemRow[];
}

export async function createMenuItem(
  stallId: number,
  input: MenuItemInput,
): Promise<MenuItemRow> {
  const { data, error } = await supabase
    .from("menu_items")
    .insert({
      stall_id: stallId,
      name: input.name.trim(),
      price: input.price,
      image_uri: input.gambar?.trim() || null,
    })
    .select(MENU_COLUMNS)
    .single();

  raise(error, "Gagal menambah menu.");
  if (!data) {
    throw new Error("Menu gagal disimpan.");
  }
  return data as MenuItemRow;
}

export async function updateMenuItem(
  stallId: number,
  menuId: number,
  input: MenuItemInput,
): Promise<MenuItemRow> {
  const { data, error } = await supabase
    .from("menu_items")
    .update({
      name: input.name.trim(),
      price: input.price,
      image_uri: input.gambar?.trim() || null,
    })
    .eq("id", menuId)
    .eq("stall_id", stallId)
    .select(MENU_COLUMNS)
    .maybeSingle();

  raise(error, "Gagal memperbarui menu.");
  if (!data) {
    throw new Error("Menu tidak ditemukan di warung ini.");
  }
  return data as MenuItemRow;
}

export async function deleteMenuItem(
  stallId: number,
  menuId: number,
): Promise<void> {
  const { data, error } = await supabase
    .from("menu_items")
    .delete()
    .eq("id", menuId)
    .eq("stall_id", stallId)
    .select("id")
    .maybeSingle();

  raise(error, "Gagal menghapus menu.");
  if (!data) {
    throw new Error("Menu tidak ditemukan di warung ini.");
  }
}
