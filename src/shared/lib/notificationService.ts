import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { Alert, Platform } from "react-native";
import type { Href } from "expo-router";
import type { UserRole } from "@/shared/types/db";

export const DEFAULT_ANDROID_CHANNEL_ID = "default";


if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export type PushRegistrationStatus =
  | "registered"
  | "emulator"
  | "permission-denied"
  | "missing-project-id"
  | "unsupported-web"
  | "error";

export type PushRegistrationResult = {
  token: string | null;
  status: PushRegistrationStatus;
  message: string;
};


async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== "android") return;

  await Notifications.setNotificationChannelAsync(DEFAULT_ANDROID_CHANNEL_ID, {
    name: "Notifikasi Utama",
    importance: AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: "#C2410C",
    sound: "default",
  });
}


export async function ensureNotificationPermissionsAsync(): Promise<boolean> {
  if (Platform.OS === "web") return false;

  try {
    await ensureAndroidNotificationChannel();

    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    return finalStatus === "granted";
  } catch (error) {
    console.warn("Gagal meminta izin notifikasi:", error);
    return false;
  }
}


export async function registerForPushNotificationsAsync(): Promise<PushRegistrationResult> {
  if (Platform.OS === "web") {
    return {
      token: null,
      status: "unsupported-web",
      message: "Push notification tidak tersedia di platform web.",
    };
  }

  try {
    await ensureAndroidNotificationChannel();
  } catch (error) {
    console.warn("Gagal membuat Android notification channel:", error);
  }

  if (!Device.isDevice) {
    const message =
      "Harus menggunakan perangkat fisik (bukan emulator/simulator) untuk mendapatkan ExponentPushToken.";
    Alert.alert("Info Push Notification", message);
    return {
      token: null,
      status: "emulator",
      message,
    };
  }

  const hasPermission = await ensureNotificationPermissionsAsync();
  if (!hasPermission) {
    const message =
      "Izin notifikasi belum diberikan. Aktifkan izin notifikasi di Pengaturan perangkat.";
    Alert.alert("Izin Notifikasi Ditolak", message);
    return {
      token: null,
      status: "permission-denied",
      message,
    };
  }

  try {
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;

    if (!projectId) {
      throw new Error(
        "Project ID tidak ditemukan. Pastikan extra.eas.projectId sudah diset di app.json (jalankan `eas init`).",
      );
    }

    const tokenResponse = await Notifications.getExpoPushTokenAsync({
      projectId,
    });
    console.log("ExponentPushToken:", tokenResponse.data);

    return {
      token: tokenResponse.data,
      status: "registered",
      message: "ExponentPushToken berhasil terdaftar.",
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error);
    console.error("Gagal mengambil ExponentPushToken:", error);
    Alert.alert("Gagal Mengambil Push Token", message);

    const isMissingProjectId = message.toLowerCase().includes("project id");
    return {
      token: null,
      status: isMissingProjectId ? "missing-project-id" : "error",
      message,
    };
  }
}


export async function sendTableConnectedNotification(
  tableNumber?: number,
): Promise<string | null> {
  if (Platform.OS === "web") return null;

  try {
    const granted = await ensureNotificationPermissionsAsync();
    if (!granted) return null;

    const body = tableNumber
      ? `Meja ${tableNumber} terhubung! Silakan pilih menu.`
      : "Meja terhubung! Silakan pilih menu.";

    return await Notifications.scheduleNotificationAsync({
      content: {
        title: "Meja Terhubung",
        body,
        sound: "default",
        data: { screen: "/customer" },
      },
      trigger: null,
    });
  } catch (error) {
    console.warn("Gagal mengirim notifikasi lokal meja terhubung:", error);
    return null;
  }
}


export async function scheduleCartReminderNotification(
  seconds = 30,
): Promise<string | null> {
  if (Platform.OS === "web") return null;

  try {
    const granted = await ensureNotificationPermissionsAsync();
    if (!granted) return null;

    return await Notifications.scheduleNotificationAsync({
      content: {
        title: "Keranjangmu Masih Menunggu!",
        body: "Yuk selesaikan pesananmu sebelum lupa.",
        sound: "default",
        data: { screen: "/customer/cart" },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds,
        repeats: false,
        ...(Platform.OS === "android"
          ? { channelId: DEFAULT_ANDROID_CHANNEL_ID }
          : {}),
      },
    });
  } catch (error) {
    console.warn("Gagal menjadwalkan pengingat keranjang:", error);
    return null;
  }
}


export async function cancelScheduledNotification(
  notificationId: string | null | undefined,
): Promise<void> {
  if (Platform.OS === "web" || !notificationId) return;

  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (error) {
    console.warn("Gagal membatalkan notifikasi terjadwal:", error);
  }
}


export async function sendTestLocalNotification(
  role: UserRole | null,
): Promise<string | null> {
  if (Platform.OS === "web") return null;

  const granted = await ensureNotificationPermissionsAsync();
  if (!granted) return null;

  const targetScreen =
    role === "owner" ? "/owner/(tabs)/pesanan" : "/customer/cart";

  return Notifications.scheduleNotificationAsync({
    content: {
      title: "Uji Notifikasi KantekMu",
      body:
        role === "owner"
          ? "Ketuk untuk membuka halaman Pesanan Masuk."
          : "Ketuk untuk membuka halaman Keranjang.",
      sound: "default",
      data: { screen: targetScreen },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 60,
      repeats: false,
      
      ...(Platform.OS === "android"
        ? { channelId: DEFAULT_ANDROID_CHANNEL_ID }
        : {}),
    },
  });
}


export function resolveNotificationRoute(
  data: Record<string, unknown> | undefined,
  role: UserRole | null,
): Href {
  const fallback: Href =
    role === "owner" ? "/owner" : role === "customer" ? "/customer" : "/";

  if (!data) return fallback;

  const rawScreen =
    typeof data.screen === "string" ? data.screen.trim() : "";
  const rawOrderId = data.orderId;
  const orderId =
    typeof rawOrderId === "string" || typeof rawOrderId === "number"
      ? String(rawOrderId).trim()
      : "";

  if (!rawScreen) return fallback;

  if (rawScreen === "/cart" || rawScreen === "/customer/cart") {
    return role === "owner" ? "/owner/(tabs)/pesanan" : "/customer/cart";
  }

  if (
    rawScreen === "/orders" ||
    rawScreen === "/customer/orders" ||
    rawScreen === "/order-detail"
  ) {
    if (role === "owner") {
      return "/owner/(tabs)/pesanan";
    }
    if (orderId) {
      return {
        pathname: "/customer/orders",
        params: { orderId },
      };
    }
    return "/customer/orders";
  }

  if (
    rawScreen === "/owner/pesanan" ||
    rawScreen === "/owner/(tabs)/pesanan"
  ) {
    return role === "customer" ? "/customer/orders" : "/owner/(tabs)/pesanan";
  }

  if (rawScreen === "/customer" || rawScreen === "/customer/") {
    return role === "owner" ? "/owner" : "/customer";
  }

  if (rawScreen === "/owner" || rawScreen === "/owner/") {
    return role === "customer" ? "/customer" : "/owner";
  }

  if (rawScreen === "/customer/profile") {
    return role === "owner" ? "/owner/(tabs)/profil" : "/customer/profile";
  }

  if (rawScreen === "/owner/(tabs)/profil" || rawScreen === "/owner/profil") {
    return role === "customer" ? "/customer/profile" : "/owner/(tabs)/profil";
  }

  return fallback;
}
