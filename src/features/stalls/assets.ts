import { Platform } from "react-native";
import { supabase } from "@/shared/lib/supabase";

export const STALL_ASSETS_BUCKET = "stall-assets";

export type StallAssetKind = "photo" | "qris" | "menu";

type PreparedImage = {
  uri: string;
  contentType: "image/jpeg" | "image/png";
  extension: "jpg" | "png";
};

const MAX_PHOTO_WIDTH = 1200;
const MAX_QRIS_WIDTH = 1400;

function supabaseBaseUrl(): string {
  return (process.env.EXPO_PUBLIC_SUPABASE_URL ?? "")
    .replace(/\/rest\/v1\/?$/, "")
    .replace(/\/+$/, "");
}

/**
 * `stalls.image_path` / `stalls.qris_image_path` menyimpan path di bucket,
 * bukan URL penuh. URL publik dibentuk di sini agar satu sumber kebenaran.
 */
export function getStallAssetUrl(
  path: string | null | undefined,
): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;

  // `file://` / `content://` hanya valid di perangkat asal. Jangan pernah
  // menempelkannya ke URL Supabase; anggap tidak ada gambar.
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return null;

  const base = supabaseBaseUrl();
  if (!base) return null;

  return `${base}/storage/v1/object/public/${STALL_ASSETS_BUCKET}/${path.replace(
    /^\/+/,
    "",
  )}`;
}

async function readFileBytes(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === "web") {
    const response = await fetch(uri);
    if (!response.ok) {
      throw new Error("Gambar tidak bisa dibaca dari perangkat.");
    }
    return response.arrayBuffer();
  }

  // SDK 58: API baru `File#arrayBuffer()`, bukan readAsStringAsync legacy.
  const { File } = await import("expo-file-system");
  return new File(uri).arrayBuffer();
}

async function prepareImage(
  uri: string,
  width: number | undefined,
  kind: StallAssetKind,
): Promise<PreparedImage> {
  const { ImageManipulator, SaveFormat } = await import(
    "expo-image-manipulator"
  );

  const context = ImageManipulator.manipulate(uri);
  const maxWidth = kind === "qris" ? MAX_QRIS_WIDTH : MAX_PHOTO_WIDTH;

  // Jangan memperbesar gambar kecil: hanya perkecil bila melebihi batas.
  if (width && width > maxWidth) {
    context.resize({ width: maxWidth, height: null });
  }

  const image = await context.renderAsync();

  if (kind === "qris") {
    // QRIS harus tetap tajam saat dipindai, jadi simpan lossless sebagai PNG.
    const result = await image.saveAsync({
      format: SaveFormat.PNG,
      compress: 1,
    });
    return { uri: result.uri, contentType: "image/png", extension: "png" };
  }

  const result = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: 0.75,
  });
  return { uri: result.uri, contentType: "image/jpeg", extension: "jpg" };
}

/**
 * Kompres + unggah foto warung/QRIS ke `stall-assets/stall/<uid>/...`.
 * Policy Storage di 004 memakai folder kedua sebagai `auth.uid()`.
 */
export async function uploadStallImage(
  ownerId: string,
  kind: StallAssetKind,
  source: { uri: string; width?: number },
): Promise<string> {
  const prepared = await prepareImage(source.uri, source.width, kind);
  const path = `stall/${ownerId}/${kind}-${Date.now()}.${prepared.extension}`;
  const bytes = await readFileBytes(prepared.uri);

  const { error } = await supabase.storage
    .from(STALL_ASSETS_BUCKET)
    .upload(path, bytes, {
      contentType: prepared.contentType,
      upsert: false,
    });

  if (error) {
    throw new Error(error.message || "Gambar gagal diunggah.");
  }

  return path;
}

/** Hapus aset lama setelah path baris warung/menu berhasil diganti. */
export async function deleteStallImage(
  path: string | null | undefined,
): Promise<void> {
  if (!path) return;

  // Menu lama bisa saja masih menyimpan URL eksternal atau URI lokal (`file://`).
  // Jangan coba menghapusnya dari bucket kita.
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) return;

  const { error } = await supabase.storage
    .from(STALL_ASSETS_BUCKET)
    .remove([path]);

  if (error) {
    // Kegagalan menghapus aset lama tidak boleh membatalkan perubahan baris.
    console.warn("Gagal menghapus aset lama:", error.message);
  }
}
