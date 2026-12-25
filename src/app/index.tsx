import { Redirect } from "expo-router";

/**
 * Pintu masuk aplikasi. Semua logika "sudah login atau belum" ada di
 * `useProtectedRoute`, jadi root cukup mengarahkan ke halaman login.
 * Pengguna yang sudah punya sesi akan langsung dilempar ke dashboard sesuai
 * role di `profiles`.
 */
export default function Index() {
  return <Redirect href="/login" />;
}
