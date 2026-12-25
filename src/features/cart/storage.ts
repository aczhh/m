import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import type { CartItem, SelectedTable } from "@/shared/types/db";

export type CartSession = {
  cart: CartItem[];
  table: SelectedTable | null;
  reminderNotificationId?: string | null;
};

const sessionKey = (userId: string) => `kantekmu_session_${userId}`;
const legacyCartKey = (userId: string) => `kantekmu_cart_${userId}`;

async function readValue(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  }
  return SecureStore.getItemAsync(key);
}

async function writeValue(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, value);
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

function isCartItem(value: unknown): value is CartItem {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.price === "number" &&
    typeof item.qty === "number" &&
    typeof item.warungId === "string" &&
    typeof item.warung === "string"
  );
}

function isSelectedTable(value: unknown): value is SelectedTable {
  if (typeof value !== "object" || value === null) return false;
  const table = value as Record<string, unknown>;
  return (
    typeof table.id === "number" &&
    typeof table.tableNumber === "number" &&
    typeof table.qrIdentifier === "string"
  );
}

function parseCart(value: unknown): CartItem[] {
  return Array.isArray(value) ? value.filter(isCartItem) : [];
}

/**
 * Keranjang + meja disimpan per akun di SecureStore, jadi tetap ada setelah
 * logout lalu login lagi dan setelah app di-restart.
 */
export async function loadCartSession(userId: string): Promise<CartSession> {
  try {
    const raw = await readValue(sessionKey(userId));
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed === "object" && parsed !== null) {
        const session = parsed as Record<string, unknown>;
        return {
          cart: parseCart(session.cart),
          table: isSelectedTable(session.table) ? session.table : null,
          reminderNotificationId:
            typeof session.reminderNotificationId === "string"
              ? session.reminderNotificationId
              : null,
        };
      }
    }

    // Migrasi dari format Batch 2 (keranjang saja).
    const legacy = await readValue(legacyCartKey(userId));
    if (legacy) {
      const parsed: unknown = JSON.parse(legacy);
      return { cart: parseCart(parsed), table: null };
    }

    return { cart: [], table: null };
  } catch (error) {
    console.error("Gagal membaca sesi keranjang tersimpan:", error);
    return { cart: [], table: null };
  }
}

export async function saveCartSession(
  userId: string,
  session: CartSession,
): Promise<void> {
  try {
    await writeValue(sessionKey(userId), JSON.stringify(session));
  } catch (error) {
    console.error("Gagal menyimpan sesi keranjang:", error);
  }
}
