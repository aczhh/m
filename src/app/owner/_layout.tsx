import { useEffect } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { useCatalog } from "@/features/catalog/CatalogProvider";

export default function OwnerLayout() {
  const { role, isLoading } = useAuth();
  const { owner, loading, error } = useCatalog();
  const router = useRouter();
  const segments = useSegments() as string[];

  // Owner baru (belum punya warung) diarahkan ke formulir setup.
  // Jika katalog gagal dimuat, jangan redirect agar tidak salah tuduh.
  useEffect(() => {
    if (isLoading || role !== "owner" || loading || error) return;

    const inSetupStall = segments.includes("setup-stall");
    if (!owner && !inSetupStall) {
      router.replace("/owner/setup-stall");
    } else if (owner && inSetupStall) {
      router.replace("/owner");
    }
  }, [role, isLoading, owner, loading, error, segments, router]);

  return <Stack screenOptions={{ headerShown: false }} />;
}
