import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { type Session, type User } from "@supabase/supabase-js";
import { ensureProfile, updatePushToken } from "@/features/profile/api";
import {
  registerForPushNotificationsAsync,
  type PushRegistrationResult,
  type PushRegistrationStatus,
} from "@/shared/lib/notificationService";
import { supabase } from "@/shared/lib/supabase";
import type { ProfileRow, UserRole } from "@/shared/types/db";

// ─── Tipe ────────────────────────────────────────────────────────────────────

type ProfileState = {
  userId: string | null;
  profile: ProfileRow | null;
  error: string | null;
  loaded: boolean;
};

type AuthContextType = {
  /** Sesi Supabase aktif (null = belum login) */
  session: Session | null;
  /** Objek user Supabase (null = belum login) */
  user: User | null;
  /** Baris `public.profiles` milik user aktif (sumber tunggal role). */
  profile: ProfileRow | null;
  /** Role dari `profiles`, bukan dari user_metadata. */
  role: UserRole | null;
  /** True selama sesi/profil sedang diinisialisasi (cegah flickering). */
  isLoading: boolean;
  /** Pesan jika profil gagal dimuat/dibuat. */
  profileError: string | null;
  /** ExponentPushToken perangkat saat ini (atau tersimpan di profil). */
  pushToken: string | null;
  /** Status pendaftaran push token terakhir. */
  pushTokenStatus: PushRegistrationStatus | "idle";
  /** Pesan diagnostik ramah pengguna untuk status push token. */
  pushTokenMessage: string | null;
  /** True saat sedang meminta izin/token push. */
  isRegisteringPush: boolean;
  /** Daftarkan ulang push token dan simpan ke state + database. */
  refreshPushToken: (
    targetUserId?: string,
  ) => Promise<PushRegistrationResult>;
  /** Keluar dari Supabase dan hapus sesi */
  signOut: () => Promise<void>;
};

// ─── Context ─────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextType | null>(null);

// ─── Provider ────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [profileState, setProfileState] = useState<ProfileState>({
    userId: null,
    profile: null,
    error: null,
    loaded: false,
  });
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [pushTokenStatus, setPushTokenStatus] = useState<
    PushRegistrationStatus | "idle"
  >("idle");
  const [pushTokenMessage, setPushTokenMessage] = useState<string | null>(null);
  const [isRegisteringPush, setIsRegisteringPush] = useState(false);
  const registeredPushUserRef = useRef<string | null>(null);

  const userId = user?.id ?? null;
  const fallbackUsername =
    (user?.user_metadata?.username as string | undefined) ??
    user?.email?.split("@")[0] ??
    "pengguna";

  useEffect(() => {
    let isMounted = true;

    // Ambil sesi yang sudah tersimpan (jika ada)
    supabase.auth.getSession().then(({ data: { session: storedSession } }) => {
      if (!isMounted) return;
      setSession(storedSession);
      setUser(storedSession?.user ?? null);
      setIsAuthLoading(false);
    });

    // Pantau perubahan sesi (login/logout/refresh token)
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!isMounted) return;
        setSession(nextSession);
        setUser(nextSession?.user ?? null);
        setIsAuthLoading(false);
      },
    );

    return () => {
      isMounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Muat (atau buat) profil setiap kali user berubah. Jangan memakai
  // user_metadata untuk role: metadata bisa diubah sendiri oleh user.
  useEffect(() => {
    if (!userId) return;

    let isMounted = true;

    void (async () => {
      try {
        const nextProfile = await ensureProfile(userId, fallbackUsername);
        if (!isMounted) return;
        setProfileState({
          userId,
          profile: nextProfile,
          error: null,
          loaded: true,
        });
      } catch (error) {
        console.error("Gagal memuat profil akun:", error);
        if (!isMounted) return;
        setProfileState({
          userId,
          profile: null,
          error:
            error instanceof Error
              ? error.message
              : "Profil akun gagal dimuat.",
          loaded: true,
        });
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [userId, fallbackUsername]);

  const refreshPushToken = useCallback(
    async (targetUserId?: string): Promise<PushRegistrationResult> => {
      const activeId = targetUserId ?? userId;
      if (activeId) {
        registeredPushUserRef.current = activeId;
      }

      setIsRegisteringPush(true);
      try {
        const result = await registerForPushNotificationsAsync();
        setPushTokenStatus(result.status);
        setPushTokenMessage(result.message);

        if (result.token) {
          setPushToken(result.token);
          if (activeId) {
            try {
              await updatePushToken(activeId, result.token);
            } catch (dbError) {
              console.warn(
                "Push token didapat tetapi gagal disimpan ke database:",
                dbError,
              );
            }
          }
        }
        return result;
      } finally {
        setIsRegisteringPush(false);
      }
    },
    [userId],
  );

  // Saat sesi/profil aktif, daftarkan push token sekali per user (non-blocking).
  useEffect(() => {
    if (!userId || !profileState.loaded || profileState.userId !== userId) {
      return;
    }
    if (!profileState.profile) return;
    if (registeredPushUserRef.current === userId) return;

    void refreshPushToken(userId);
  }, [userId, profileState, refreshPushToken]);

  const profile =
    userId && profileState.userId === userId ? profileState.profile : null;
  const profileError =
    userId && profileState.userId === userId ? profileState.error : null;
  const role: UserRole | null = profile?.role ?? null;
  const resolvedPushToken = pushToken ?? profile?.expo_push_token ?? null;
  const isLoading =
    isAuthLoading ||
    (!!userId && !(profileState.userId === userId && profileState.loaded));

  const signOut = async () => {
    await supabase.auth.signOut();
    registeredPushUserRef.current = null;
    setPushToken(null);
    setPushTokenStatus("idle");
    setPushTokenMessage(null);
    setSession(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        role,
        isLoading,
        profileError,
        pushToken: resolvedPushToken,
        pushTokenStatus,
        pushTokenMessage,
        isRegisteringPush,
        refreshPushToken,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth harus dipakai di dalam AuthProvider");
  }
  return context;
}
