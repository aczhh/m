import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/context/AuthContext";
import {
  createMenuItem,
  deleteMenuItem,
  listAvailableMenuItems,
  updateMenuItem,
} from "@/features/menu/api";
import { createStall, listStalls } from "@/features/stalls/api";
import { getStallAssetUrl } from "@/features/stalls/assets";
import type {
  MenuItem,
  MenuItemInput,
  MenuItemRow,
  OwnerWarung,
  StallRow,
  Warung,
} from "@/shared/types/db";

type CatalogContextType = {
  warungList: Warung[];
  menu: Record<string, MenuItem[]>;
  owner: OwnerWarung | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  buatWarung: (name: string) => Promise<OwnerWarung>;
  tambahMenu: (warungId: string, data: MenuItemInput) => Promise<void>;
  ubahMenu: (
    warungId: string,
    menuId: string,
    data: MenuItemInput,
  ) => Promise<void>;
  hapusMenu: (warungId: string, menuId: string) => Promise<void>;
};

const CatalogContext = createContext<CatalogContextType | null>(null);

function toMenuItem(row: MenuItemRow): MenuItem {
  return {
    id: String(row.id),
    name: row.name,
    price: row.price,
    ...(row.image_uri ? { gambar: row.image_uri } : {}),
  };
}

function groupMenuByStall(
  rows: MenuItemRow[],
): Record<string, MenuItem[]> {
  return rows.reduce<Record<string, MenuItem[]>>((grouped, row) => {
    const warungId = String(row.stall_id);
    return {
      ...grouped,
      [warungId]: [...(grouped[warungId] ?? []), toMenuItem(row)],
    };
  }, {});
}

function toDatabaseId(value: string, fieldName: string): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(`${fieldName} tidak valid.`);
  }
  return id;
}

export function CatalogProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [stalls, setStalls] = useState<StallRow[]>([]);
  const [menuRows, setMenuRows] = useState<MenuItemRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchCatalogData = useCallback(async () => {
    return Promise.all([listStalls(), listAvailableMenuItems()]);
  }, []);

  useEffect(() => {
    let isMounted = true;

    void (async () => {
      try {
        const [nextStalls, nextMenuRows] = await fetchCatalogData();
        if (!isMounted) return;
        setStalls(nextStalls);
        setMenuRows(nextMenuRows);
        setError(null);
      } catch (err) {
        console.error("Gagal memuat katalog dari Supabase:", err);
        if (!isMounted) return;
        setError(
          err instanceof Error
            ? err.message
            : "Data warung dan menu gagal dimuat.",
        );
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [fetchCatalogData]);

  const refresh = useCallback(async () => {
    try {
      const [nextStalls, nextMenuRows] = await fetchCatalogData();
      setStalls(nextStalls);
      setMenuRows(nextMenuRows);
      setError(null);
    } catch (err) {
      console.error("Gagal memperbarui katalog dari Supabase:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Data warung dan menu gagal dimuat.",
      );
    }
  }, [fetchCatalogData]);

  const warungList = useMemo<Warung[]>(
    () =>
      stalls.map((stall) => {
        const imageUrl = getStallAssetUrl(stall.image_path);
        const qrisImageUrl = getStallAssetUrl(stall.qris_image_path);
        return {
          id: String(stall.id),
          name: stall.name,
          ...(imageUrl ? { imageUrl } : {}),
          ...(qrisImageUrl ? { qrisImageUrl } : {}),
        };
      }),
    [stalls],
  );

  const menu = useMemo(() => groupMenuByStall(menuRows), [menuRows]);

  // Warung milik akun yang sedang login, dicari dari daftar publik.
  const owner = useMemo<OwnerWarung | null>(() => {
    if (!userId) return null;
    const stall = stalls.find((item) => item.owner_id === userId);
    return stall
      ? { warungId: String(stall.id), namaWarung: stall.name }
      : null;
  }, [stalls, userId]);

  const buatWarung = useCallback(
    async (name: string): Promise<OwnerWarung> => {
      if (!userId) {
        throw new Error("Sesi login tidak ditemukan.");
      }
      const stall = await createStall(userId, name);
      await refresh();
      return { warungId: String(stall.id), namaWarung: stall.name };
    },
    [refresh, userId],
  );

  const tambahMenu = useCallback(
    async (warungId: string, data: MenuItemInput) => {
      await createMenuItem(toDatabaseId(warungId, "ID warung"), data);
      await refresh();
    },
    [refresh],
  );

  const ubahMenu = useCallback(
    async (warungId: string, menuId: string, data: MenuItemInput) => {
      await updateMenuItem(
        toDatabaseId(warungId, "ID warung"),
        toDatabaseId(menuId, "ID menu"),
        data,
      );
      await refresh();
    },
    [refresh],
  );

  const hapusMenu = useCallback(
    async (warungId: string, menuId: string) => {
      await deleteMenuItem(
        toDatabaseId(warungId, "ID warung"),
        toDatabaseId(menuId, "ID menu"),
      );
      await refresh();
    },
    [refresh],
  );

  return (
    <CatalogContext.Provider
      value={{
        warungList,
        menu,
        owner,
        loading,
        error,
        refresh,
        buatWarung,
        tambahMenu,
        ubahMenu,
        hapusMenu,
      }}
    >
      {children}
    </CatalogContext.Provider>
  );
}

export function useCatalog() {
  const context = useContext(CatalogContext);
  if (!context) {
    throw new Error("useCatalog harus dipakai di dalam CatalogProvider");
  }
  return context;
}
