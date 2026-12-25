import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from "expo-audio";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/shared/lib/supabase";
import type {
  CartItem,
  OrderDetail,
  OrderSummary,
  SelectedTable,
} from "@/shared/types/db";
import {
  confirmPayment,
  listMyOrders,
  listOwnerOrders,
  markItemDelivered,
  placeOrder,
} from "./api";

type OrdersContextType = {
  /** Pesanan sesuai peran: milik customer, atau yang memuat menu owner. */
  pesanan: OrderDetail[];
  /** True selama data pesanan akun aktif belum selesai dimuat. */
  isLoading: boolean;
  error: string | null;
  /** Muat ulang manual (mis. pull-to-refresh). */
  refresh: () => Promise<void>;
  /** Checkout RPC; mengembalikan ringkasan per warung. */
  checkout: (
    table: SelectedTable,
    cart: CartItem[],
  ) => Promise<OrderSummary[]>;
  /** Customer menandai satu item sudah diterima. */
  konfirmasiDiterima: (itemId: number) => Promise<void>;
  /** Owner mengonfirmasi pembayaran QRIS. */
  konfirmasiPembayaran: (paymentId: number) => Promise<void>;
};

const OrdersContext = createContext<OrdersContextType | null>(null);

type OrdersState = {
  ownerId: string | null;
  orders: OrderDetail[];
  loaded: boolean;
  error: string | null;
};

const DING_SOURCE = require("../../../assets/sounds/ding.wav");

export function OrdersProvider({ children }: { children: ReactNode }) {
  const { user, role } = useAuth();
  const userId = user?.id ?? null;
  const activeRole = role;

  const [state, setState] = useState<OrdersState>({
    ownerId: null,
    orders: [],
    loaded: false,
    error: null,
  });

  const knownOrderIdsRef = useRef<Set<number>>(new Set());
  const loadedForRef = useRef<string | null>(null);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dingPlayerRef = useRef<AudioPlayer | null>(null);

  // Player dibuat di effect (bukan hook useAudioPlayer) supaya render statis
  // web/SSR tidak menyentuh `Audio` sebelum ada browser. Effect hanya jalan di client.
  useEffect(() => {
    let player: AudioPlayer | null = null;
    let cancelled = false;

    void (async () => {
      try {
        const nextPlayer = createAudioPlayer(DING_SOURCE);
        if (cancelled) {
          nextPlayer.release();
          return;
        }
        player = nextPlayer;
        dingPlayerRef.current = nextPlayer;
        // Suara notifikasi tetap berbunyi walau mode senyap aktif.
        await setAudioModeAsync({ playsInSilentMode: true });
      } catch (error) {
        console.warn("Gagal menyiapkan suara pesanan:", error);
      }
    })();

    return () => {
      cancelled = true;
      dingPlayerRef.current = null;
      player?.release();
    };
  }, []);

  const playDing = useCallback(() => {
    const player = dingPlayerRef.current;
    if (!player) return;

    void (async () => {
      try {
        await player.seekTo(0);
        player.play();
      } catch (error) {
        console.warn("Gagal memutar suara pesanan:", error);
      }
    })();
  }, []);

  const applyOrders = useCallback(
    (next: OrderDetail[], forUserId: string) => {
      const hasLoaded = loadedForRef.current === forUserId;
      const hasNewOrder =
        hasLoaded &&
        activeRole === "owner" &&
        next.some((order) => !knownOrderIdsRef.current.has(order.id));

      knownOrderIdsRef.current = new Set(next.map((order) => order.id));
      loadedForRef.current = forUserId;
      setState({ ownerId: forUserId, orders: next, loaded: true, error: null });

      // Ding hanya untuk pesanan baru, bukan saat data pertama kali dimuat
      // atau saat status item/pembayaran berubah.
      if (hasNewOrder) {
        playDing();
      }
    },
    [activeRole, playDing],
  );

  const fetchOrders = useCallback(async (): Promise<OrderDetail[]> => {
    if (!userId || !activeRole) return [];
    return activeRole === "owner" ? listOwnerOrders() : listMyOrders();
  }, [userId, activeRole]);

  const refresh = useCallback(async () => {
    if (!userId || !activeRole) return;

    try {
      const next = await fetchOrders();
      applyOrders(next, userId);
    } catch (error) {
      console.error("Gagal memuat pesanan:", error);
      const message =
        error instanceof Error ? error.message : "Pesanan gagal dimuat.";
      setState((current) =>
        current.ownerId === userId
          ? { ...current, loaded: true, error: message }
          : { ownerId: userId, orders: [], loaded: true, error: message },
      );
    }
  }, [userId, activeRole, fetchOrders, applyOrders]);

  // Muat data saat akun/peran berubah.
  useEffect(() => {
    if (!userId || !activeRole) return;

    let active = true;

    void (async () => {
      try {
        const next = await fetchOrders();
        if (active) {
          applyOrders(next, userId);
        }
      } catch (error) {
        console.error("Gagal memuat pesanan:", error);
        if (!active) return;
        setState({
          ownerId: userId,
          orders: [],
          loaded: true,
          error:
            error instanceof Error ? error.message : "Pesanan gagal dimuat.",
        });
      }
    })();

    return () => {
      active = false;
    };
  }, [userId, activeRole, fetchOrders, applyOrders]);

  // Realtime khusus owner: setiap item baru masuk, muat ulang lalu bunyikan ding
  // bila benar-benar ada order baru milik warung ini.
  useEffect(() => {
    if (!userId || activeRole !== "owner") return;

    const channel = supabase
      .channel(`order-items-owner-${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "order_items" },
        () => {
          if (refreshTimerRef.current) {
            clearTimeout(refreshTimerRef.current);
          }
          // Satu checkout bisa menulis beberapa item; debounce agar sekali muat.
          refreshTimerRef.current = setTimeout(() => {
            refreshTimerRef.current = null;
            void refresh();
          }, 400);
        },
      );

    channel.subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.warn("Realtime pesanan terputus:", status);
      }
    });

    return () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      void supabase.removeChannel(channel);
    };
  }, [userId, activeRole, refresh]);

  const checkout = useCallback(
    async (table: SelectedTable, cart: CartItem[]) => {
      if (cart.length === 0) {
        throw new Error("Keranjang masih kosong.");
      }

      const summaries = await placeOrder(
        table.id,
        cart.map((item) => ({
          menuItemId: Number(item.id),
          quantity: item.qty,
        })),
      );

      await refresh();
      return summaries;
    },
    [refresh],
  );

  const konfirmasiDiterima = useCallback(
    async (itemId: number) => {
      await markItemDelivered(itemId);
      await refresh();
    },
    [refresh],
  );

  const konfirmasiPembayaran = useCallback(
    async (paymentId: number) => {
      await confirmPayment(paymentId);
      await refresh();
    },
    [refresh],
  );

  const pesanan = state.ownerId === userId ? state.orders : [];
  const isLoading = !!userId && !(state.ownerId === userId && state.loaded);
  const error = state.ownerId === userId ? state.error : null;

  return (
    <OrdersContext.Provider
      value={{
        pesanan,
        isLoading,
        error,
        refresh,
        checkout,
        konfirmasiDiterima,
        konfirmasiPembayaran,
      }}
    >
      {children}
    </OrdersContext.Provider>
  );
}

export function useOrders() {
  const context = useContext(OrdersContext);
  if (!context) {
    throw new Error("useOrders harus dipakai di dalam OrdersProvider");
  }
  return context;
}
