import { supabase } from "@/shared/lib/supabase";
import type { ProfileRow } from "@/shared/types/db";

const LEGACY_PROFILE_COLUMNS = "id, username, role, created_at, updated_at";
const PROFILE_COLUMNS =
  "id, username, role, expo_push_token, created_at, updated_at";

function isMissingPushTokenColumn(
  error: { code?: string; message?: string } | null,
): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    (error.message?.includes("expo_push_token") ?? false)
  );
}

function raise(error: { message: string } | null, fallback: string): void {
  if (error) {
    throw new Error(error.message || fallback);
  }
}

export async function getProfile(userId: string): Promise<ProfileRow | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();

  if (isMissingPushTokenColumn(error)) {
    const fallback = await supabase
      .from("profiles")
      .select(LEGACY_PROFILE_COLUMNS)
      .eq("id", userId)
      .maybeSingle();
    raise(fallback.error, "Gagal memuat profil akun.");
    return (fallback.data as ProfileRow | null) ?? null;
  }

  raise(error, "Gagal memuat profil akun.");
  return (data as ProfileRow | null) ?? null;
}

/**
 * Pastikan user punya baris profil. Trigger signup seharusnya sudah membuatnya;
 * fungsi ini menutup celah untuk user lama / trigger yang gagal.
 *
 * Baris yang dibuat lewat jalur ini SELALU customer, karena policy insert hanya
 * mengizinkan `role = 'customer'`. Role owner hanya boleh diberikan oleh trigger
 * signup atau admin lewat SQL.
 */
export async function ensureProfile(
  userId: string,
  fallbackUsername: string,
): Promise<ProfileRow> {
  const existing = await getProfile(userId);
  if (existing) return existing;

  let { data, error } = await supabase
    .from("profiles")
    .insert({
      id: userId,
      username: fallbackUsername.trim() || "pengguna",
      role: "customer",
    })
    .select(PROFILE_COLUMNS)
    .maybeSingle();

  if (isMissingPushTokenColumn(error)) {
    const fallback = await supabase
      .from("profiles")
      .insert({
        id: userId,
        username: fallbackUsername.trim() || "pengguna",
        role: "customer",
      })
      .select(LEGACY_PROFILE_COLUMNS)
      .maybeSingle();
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (data) return data as ProfileRow;

  // Bisa jadi trigger signup menang balapan; coba baca sekali lagi.
  const retry = await getProfile(userId);
  if (retry) return retry;

  raise(error, "Profil akun tidak ditemukan dan gagal dibuat.");
  throw new Error("Profil akun tidak ditemukan dan gagal dibuat.");
}

export async function updateUsername(
  userId: string,
  username: string,
): Promise<ProfileRow> {
  const trimmed = username.trim();
  if (!trimmed) {
    throw new Error("Username wajib diisi.");
  }

  const { data, error } = await supabase
    .from("profiles")
    .update({ username: trimmed })
    .eq("id", userId)
    .select(PROFILE_COLUMNS)
    .maybeSingle();

  raise(error, "Gagal memperbarui profil.");
  if (!data) {
    throw new Error("Profil tidak ditemukan.");
  }
  return data as ProfileRow;
}

export async function updatePushToken(
  userId: string,
  token: string | null,
): Promise<boolean> {
  const { error } = await supabase
    .from("profiles")
    .update({ expo_push_token: token })
    .eq("id", userId);

  if (isMissingPushTokenColumn(error)) {
    console.warn(
      "Kolom profiles.expo_push_token belum ada. Jalankan migrasi 010_profile_push_token.sql di Supabase.",
    );
    return false;
  }

  raise(error, "Gagal menyimpan push token.");
  return true;
}
