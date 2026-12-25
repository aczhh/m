import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/context/AuthContext";
import {
  cancelScheduledNotification,
  scheduleCartReminderNotification,
} from "@/shared/lib/notificationService";
import type { CartItem, SelectedTable } from "@/shared/types/db";
import {
  loadCartSession,
  saveCartSession,
  type CartSession,
} from "./storage";

type CartContextType = {
  /** Nomor meja aktif sebagai string untuk ditampilkan ("" = belum scan). */
  nomorMeja: string;
  /** Meja aktif lengkap (id DB + nomor + kode QR) untuk checkout. */
  selectedTable: SelectedTable | null;
  setSelectedTable: (table: SelectedTable | null) => void;
  cart: CartItem[];
  tambahKeKeranjang: (item: Omit<CartItem, "qty">) => void;
  ubahJumlah: (id: string, perubahan: number) => void;
  clearCart: () => void;
  /** Batalkan jadwal notifikasi pengingat keranjang yang tersimpan. */
  cancelCartReminder: () => Promise<void>;
  /** True setelah keranjang + meja selesai dipulihkan dari SecureStore. */
  isCartLoaded: boolean;
};

const CartContext = createContext<CartContextType | null>(null);

const EMPTY_SESSION: CartSession = {
  cart: [],
  table: null,
  reminderNotificationId: null,
};

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [session, setSession] = useState<CartSession>(EMPTY_SESSION);
  const [sessionOwnerId, setSessionOwnerId] = useState<string | null>(null);
  const ownerRef = useRef<string | null>(null);
  const reminderIdRef = useRef<string | null>(null);
  const reminderVersionRef = useRef(0);
  const reminderQueueRef = useRef<Promise<void>>(Promise.resolve());

  // Data yang tampil hanya milik akun aktif. Saat logout otomatis kosong,
  // tetapi data akun lama tetap tersimpan di SecureStore.
  const cart = userId && sessionOwnerId === userId ? session.cart : [];
  const selectedTable =
    userId && sessionOwnerId === userId ? session.table : null;
  const nomorMeja = selectedTable ? String(selectedTable.tableNumber) : "";
  const isCartLoaded = !userId || sessionOwnerId === userId;

  // Pulihkan keranjang + meja milik akun yang sedang login.
  useEffect(() => {
    const activeUserId = user?.id;
    if (!activeUserId) return;

    let isMounted = true;

    void (async () => {
      const stored = await loadCartSession(activeUserId);
      if (!isMounted) return;
      // Jika user sudah mengubah keranjang sebelum load selesai, jangan timpa.
      if (ownerRef.current === activeUserId) return;
      ownerRef.current = activeUserId;
      reminderIdRef.current = stored.reminderNotificationId ?? null;
      setSession(stored);
      setSessionOwnerId(activeUserId);
    })();

    return () => {
      isMounted = false;
    };
  }, [user?.id]);

  // Simpan otomatis setiap perubahan keranjang/meja untuk akun ini.
  useEffect(() => {
    if (userId && sessionOwnerId === userId) {
      void saveCartSession(userId, session);
    }
  }, [session, userId, sessionOwnerId]);

  const updateSession = useCallback(
    (
      ownerId: string | null,
      updater: (current: CartSession) => CartSession,
    ) => {
      if (!ownerId) return;
      ownerRef.current = ownerId;
      setSession((current) =>
        updater(sessionOwnerId === ownerId ? current : EMPTY_SESSION),
      );
      setSessionOwnerId(ownerId);
    },
    [sessionOwnerId],
  );

  const setSelectedTable = (table: SelectedTable | null) => {
    updateSession(userId, (current) => ({ ...current, table }));
  };

  const cancelCartReminder = useCallback(async () => {
    reminderVersionRef.current += 1;
    const previousId = reminderIdRef.current;
    reminderIdRef.current = null;
    updateSession(userId, (current) => ({
      ...current,
      reminderNotificationId: null,
    }));
    await cancelScheduledNotification(previousId);
  }, [userId, updateSession]);

  const rescheduleCartReminder = useCallback(() => {
    if (!userId) return;

    const scheduledVersion = ++reminderVersionRef.current;

    // Antrikan operasi batal + jadwalkan agar klik cepat pada beberapa menu
    // tidak pernah menumpuk jadwal pengingat.
    reminderQueueRef.current = reminderQueueRef.current.then(async () => {
      const previousId = reminderIdRef.current;
      reminderIdRef.current = null;

      if (previousId) {
        await cancelScheduledNotification(previousId);
      }

      if (reminderVersionRef.current !== scheduledVersion) {
        return;
      }

      const nextId = await scheduleCartReminderNotification(30);
      if (reminderVersionRef.current !== scheduledVersion) {
        // Keranjang keburu di-checkout / dikosongkan saat penjadwalan berjalan.
        await cancelScheduledNotification(nextId);
        return;
      }

      reminderIdRef.current = nextId;
      updateSession(userId, (current) => ({
        ...current,
        reminderNotificationId: nextId,
      }));
    });
  }, [userId, updateSession]);

  const tambahKeKeranjang = (item: Omit<CartItem, "qty">) => {
    updateSession(userId, (current) => {
      const sudahAda = current.cart.find(
        (cartItem) => cartItem.id === item.id,
      );
      const nextCart = sudahAda
        ? current.cart.map((cartItem) =>
            cartItem.id === item.id
              ? { ...cartItem, qty: cartItem.qty + 1 }
              : cartItem,
          )
        : [...current.cart, { ...item, qty: 1 }];
      return { ...current, cart: nextCart };
    });
    rescheduleCartReminder();
  };

  const ubahJumlah = (id: string, perubahan: number) => {
    const nextIsEmpty =
      cart
        .map((item) =>
          item.id === id ? { ...item, qty: item.qty + perubahan } : item,
        )
        .filter((item) => item.qty > 0).length === 0;

    updateSession(userId, (current) => ({
      ...current,
      cart: current.cart
        .map((item) =>
          item.id === id ? { ...item, qty: item.qty + perubahan } : item,
        )
        .filter((item) => item.qty > 0),
    }));

    if (nextIsEmpty) {
      void cancelCartReminder();
    }
  };

  const clearCart = () => {
    reminderVersionRef.current += 1;
    updateSession(userId, (current) => ({
      ...current,
      cart: [],
      reminderNotificationId: null,
    }));
    const previousId = reminderIdRef.current;
    reminderIdRef.current = null;
    void cancelScheduledNotification(previousId);
  };

  return (
    <CartContext.Provider
      value={{
        nomorMeja,
        selectedTable,
        setSelectedTable,
        cart,
        tambahKeKeranjang,
        ubahJumlah,
        clearCart,
        cancelCartReminder,
        isCartLoaded,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart harus dipakai di dalam CartProvider");
  }
  return context;
}
