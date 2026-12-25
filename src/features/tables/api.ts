import { supabase } from "@/shared/lib/supabase";
import type { TableRow } from "@/shared/types/db";

const TABLE_COLUMNS = "id, table_number, qr_identifier, is_active";

function raise(error: { message: string } | null, fallback: string): void {
  if (error) {
    throw new Error(error.message || fallback);
  }
}

export async function listTables(): Promise<TableRow[]> {
  const { data, error } = await supabase
    .from("tables")
    .select(TABLE_COLUMNS)
    .eq("is_active", 1)
    .order("table_number", { ascending: true });

  raise(error, "Gagal memuat daftar meja.");
  return (data ?? []) as TableRow[];
}

export async function getTableById(tableId: number): Promise<TableRow | null> {
  const { data, error } = await supabase
    .from("tables")
    .select(TABLE_COLUMNS)
    .eq("id", tableId)
    .maybeSingle();

  raise(error, "Gagal memuat data meja.");
  return (data as TableRow | null) ?? null;
}

export async function resolveTableByCode(
  qrIdentifier: string,
): Promise<TableRow | null> {
  const code = qrIdentifier.trim();
  if (!code) {
    return null;
  }

  const { data, error } = await supabase
    .from("tables")
    .select(TABLE_COLUMNS)
    .eq("qr_identifier", code)
    .eq("is_active", 1)
    .maybeSingle();

  raise(error, "Gagal memeriksa kode QR meja.");
  return (data as TableRow | null) ?? null;
}
