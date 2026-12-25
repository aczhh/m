import { supabase } from "@/shared/lib/supabase";
import type { StallRow } from "@/shared/types/db";

const STALL_COLUMNS = "id, owner_id, name, image_path, qris_image_path";

function raise(error: { message: string } | null, fallback: string): void {
  if (error) {
    throw new Error(error.message || fallback);
  }
}

export async function listStalls(): Promise<StallRow[]> {
  const { data, error } = await supabase
    .from("stalls")
    .select(STALL_COLUMNS)
    .order("name", { ascending: true });

  raise(error, "Gagal memuat daftar warung.");
  return (data ?? []) as StallRow[];
}

export async function getStallByOwner(ownerId: string): Promise<StallRow | null> {
  const { data, error } = await supabase
    .from("stalls")
    .select(STALL_COLUMNS)
    .eq("owner_id", ownerId)
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();

  raise(error, "Gagal memuat warung milik akun ini.");
  return (data as StallRow | null) ?? null;
}

export async function createStall(
  ownerId: string,
  name: string,
): Promise<StallRow> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error("Nama warung wajib diisi.");
  }

  const { data, error } = await supabase
    .from("stalls")
    .insert({ owner_id: ownerId, name: trimmed })
    .select(STALL_COLUMNS)
    .single();

  raise(error, "Gagal menyimpan warung.");
  if (!data) {
    throw new Error("Warung gagal disimpan.");
  }
  return data as StallRow;
}

export async function updateStallAssets(
  stallId: number,
  patch: Pick<StallRow, "image_path" | "qris_image_path">,
): Promise<StallRow> {
  const { data, error } = await supabase
    .from("stalls")
    .update(patch)
    .eq("id", stallId)
    .select(STALL_COLUMNS)
    .maybeSingle();

  raise(error, "Gagal memperbarui aset warung.");
  if (!data) {
    throw new Error("Warung tidak ditemukan atau bukan milik akun ini.");
  }
  return data as StallRow;
}

export async function updateStallName(
  stallId: number,
  name: string,
): Promise<StallRow> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error("Nama warung wajib diisi.");
  }

  const { data, error } = await supabase
    .from("stalls")
    .update({ name: trimmed })
    .eq("id", stallId)
    .select(STALL_COLUMNS)
    .maybeSingle();

  raise(error, "Gagal memperbarui nama warung.");
  if (!data) {
    throw new Error("Warung tidak ditemukan atau bukan milik akun ini.");
  }
  return data as StallRow;
}
