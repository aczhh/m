import { useCallback, useEffect, useRef } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { Stack, useRouter } from "expo-router";

import { AuthProvider, useAuth } from "../context/AuthContext";
import { CartProvider } from "@/features/cart/CartProvider";
import { CatalogProvider } from "@/features/catalog/CatalogProvider";
import { OrdersProvider } from "@/features/orders/OrdersProvider";
import { resolveNotificationRoute } from "@/shared/lib/notificationService";
import { useProtectedRoute } from "../hooks/useProtectedRoute";


function RootNavigator() {
  useProtectedRoute();
  const router = useRouter();
  const { role, session, isLoading } = useAuth();
  const handledResponseIdsRef = useRef<Set<string>>(new Set());
  const pendingResponseRef = useRef<Notifications.NotificationResponse | null>(
    null,
  );

  const navigateFromNotification = useCallback(
    (response: Notifications.NotificationResponse) => {
      const id = response.notification.request.identifier;
      if (handledResponseIdsRef.current.has(id)) return;
      handledResponseIdsRef.current.add(id);

      const data = response.notification.request.content.data as
        | Record<string, unknown>
        | undefined;
      const target = resolveNotificationRoute(data, session ? role : null);
      router.push(target);
    },
    [role, router, session],
  );

  // Jika ada tap notifikasi saat sesi/profil masih loading (cold-start),
  // jalankan navigasi begitu status auth siap agar tidak bentrok dengan guard.
  useEffect(() => {
    if (isLoading || !pendingResponseRef.current) return;

    const pending = pendingResponseRef.current;
    pendingResponseRef.current = null;
    navigateFromNotification(pending);
    void Notifications.clearLastNotificationResponseAsync().catch(() => {});
  }, [isLoading, navigateFromNotification]);

  useEffect(() => {
    if (Platform.OS === "web") return;

    // 1. Listener saat notifikasi diterima ketika aplikasi sedang foreground
    const receivedSubscription = Notifications.addNotificationReceivedListener(
      (notification) => {
        console.log(
          "Notifikasi diterima (foreground):",
          notification.request.content.title,
        );
      },
    );

    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener((response) => {
        if (isLoading) {
          pendingResponseRef.current = response;
          return;
        }
        navigateFromNotification(response);
        void Notifications.clearLastNotificationResponseAsync().catch(() => {});
      });

    let isMounted = true;
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!isMounted || !response) return;
        const id = response.notification.request.identifier;
        if (handledResponseIdsRef.current.has(id)) return;

        if (isLoading) {
          pendingResponseRef.current = response;
          return;
        }

        navigateFromNotification(response);
        void Notifications.clearLastNotificationResponseAsync().catch(() => {});
      })
      .catch((error) => {
        console.warn("Gagal membaca respons notifikasi terakhir:", error);
      });

    return () => {
      isMounted = false;
      receivedSubscription.remove();
      responseSubscription.remove();
    };
  }, [isLoading, navigateFromNotification]);

  return <Stack screenOptions={{ headerShown: false }} />;
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <CatalogProvider>
        <OrdersProvider>
          <CartProvider>
            <RootNavigator />
          </CartProvider>
        </OrdersProvider>
      </CatalogProvider>
    </AuthProvider>
  );
}
