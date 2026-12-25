import { useEffect } from "react";
import { useRouter, useSegments } from "expo-router";
import { useAuth } from "@/context/AuthContext";

/**
 * Hook guard untuk melindungi rute berdasarkan status autentikasi & role.
 *
 * Aturan:
 * 1. isLoading  → tunggu sesi DAN profil selesai dimuat (cegah flickering).
 * 2. !session   → jika coba akses /customer atau /owner, redirect ke /login.
 * 3. session tanpa profil (gagal dimuat/dibuat) → kembali ke /login.
 * 4. session + profil:
 *    - di halaman auth → redirect sesuai role dari `profiles`
 *    - role mismatch   → redirect ke dashboard yang benar.
 */
export function useProtectedRoute() {
  const { session, role, profile, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    // Jangan lakukan navigasi apapun saat sesi/profil masih loading
    if (isLoading) return;

    // Segmen pertama menunjukkan grup rute saat ini. Halaman auth berada di
    // grup `(auth)`, jadi nama grup itu yang dicek, bukan nama file lama.
    const firstSegment = segments[0] as string | undefined;

    const isInAuthPage = !firstSegment || firstSegment === "(auth)";
    const isInOwnerRoute = firstSegment === "owner";
    const isInCustomerRoute = firstSegment === "customer";
    const isInProtectedRoute = isInOwnerRoute || isInCustomerRoute;

    if (!session) {
      // Pengguna belum login → paksa ke /login jika mencoba akses protected route
      if (isInProtectedRoute) {
        router.replace("/login");
      }
      return;
    }

    // Sesi ada tetapi profil tidak bisa dimuat/dibuat. Jangan tebak role.
    if (!profile) {
      if (isInProtectedRoute) {
        router.replace("/login");
      }
      return;
    }

    // Pengguna sudah login dan profil siap
    if (isInAuthPage) {
      // Redirect dari halaman auth ke dashboard sesuai role di profiles
      router.replace(role === "owner" ? "/owner" : "/customer");
      return;
    }

    // Cegah role mismatch
    if (isInOwnerRoute && role !== "owner") {
      router.replace("/customer");
      return;
    }

    if (isInCustomerRoute && role !== "customer") {
      router.replace("/owner");
      return;
    }
  }, [session, role, profile, isLoading, segments, router]);
}
