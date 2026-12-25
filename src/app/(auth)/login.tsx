import AuthPageLayout from "@/components/AuthPageLayout";
import { useAuth } from "@/context/AuthContext";
import { ensureProfile } from "@/features/profile/api";
import { supabase } from "@/shared/lib/supabase";
import { styles } from "@/styles/loginStyles";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";

type LoginRole = "owner" | "customer";

type LoginField = {
  userName: string;
  label: string;
  placeholder: string;
  keyboardType?: TextInputProps["keyboardType"];
  secureTextEntry?: boolean;
  autoCapitalize?: TextInputProps["autoCapitalize"];
  autoCorrect?: boolean;
};

const LOGIN_FIELDS: LoginField[] = [
  {
    userName: "email",
    label: "Email",
    placeholder: "Masukkan email",
    keyboardType: "email-address",
    autoCapitalize: "none",
    autoCorrect: false,
  },
  {
    userName: "password",
    label: "Password",
    placeholder: "Masukkan password",
    secureTextEntry: true,
    autoCapitalize: "none",
  },
];

const LOGIN_ROLES: { value: LoginRole; label: string }[] = [
  { value: "owner", label: "Owner" },
  { value: "customer", label: "Customer" },
];

export default function LoginScreen() {
  const router = useRouter();
  const { refreshPushToken } = useAuth();
  const [role, setRole] = useState<LoginRole>("customer");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLogin = async () => {
    if (isSubmitting) return;

    if (!identifier.trim()) {
      Alert.alert("Login gagal", "Email wajib diisi.");
      return;
    }
    if (!password.trim()) {
      Alert.alert("Login gagal", "Password wajib diisi.");
      return;
    }

    setIsSubmitting(true);
    try {
      // ── Autentikasi via Supabase ───────────────────────────────────────────
      const { data, error } = await supabase.auth.signInWithPassword({
        email: identifier.trim().toLowerCase(),
        password,
      });

      if (error) {
        throw error;
      }

      const supabaseUser = data.user;
      if (!supabaseUser) {
        throw new Error("Akun tidak ditemukan setelah login.");
      }

      // ── Role dibaca dari public.profiles (bukan user_metadata) ─────────────
      // Metadata bisa diubah sendiri oleh user, jadi tidak boleh dipercaya.
      const profile = await ensureProfile(
        supabaseUser.id,
        (supabaseUser.user_metadata?.username as string | undefined) ??
          supabaseUser.email?.split("@")[0] ??
          "pengguna",
      );

      if (profile.role !== role) {
        // Batalkan sesi agar tidak setengah login.
        await supabase.auth.signOut();
        throw new Error(
          `Akun ini terdaftar sebagai ${
            profile.role === "owner" ? "Owner" : "Customer"
          }. Silakan pilih peran ${
            profile.role === "owner" ? "Owner" : "Customer"
          } untuk masuk.`,
        );
      }

      // Daftarkan perangkat untuk push notification tanpa memblokir navigasi.
      void refreshPushToken(supabaseUser.id);

      // Sesi tersimpan di SecureStore, jadi pengguna tetap masuk setelah
      // aplikasi ditutup. Warung owner dimuat otomatis oleh CatalogProvider.
      router.replace(profile.role === "owner" ? "/owner" : "/customer");
    } catch (error: unknown) {
      let message = "Terjadi kesalahan saat masuk.";
      if (error instanceof Error) {
        if (error.message.includes("Invalid login credentials")) {
          message =
            "Email atau password salah. Pastikan data yang dimasukkan benar.";
        } else if (error.message.includes("Email not confirmed")) {
          message =
            "Email belum dikonfirmasi. Silakan periksa inbox email kamu atau konfirmasi akun di dashboard Supabase.";
        } else {
          message = error.message;
        }
      }
      Alert.alert("Login gagal", message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthPageLayout screenID="login-screen" panelID="login-form-panel">
      <View style={styles.formContent}>
        <View style={styles.headingBlock}>
          <Text style={styles.eyebrow}>SELAMAT DATANG</Text>
          <Text style={styles.title}>Senang melihatmu lagi!</Text>
          <Text style={styles.subtitle}>
            Masuk untuk melanjutkan pengalaman terbaik bersama KantekMu.
          </Text>
        </View>

        <View style={styles.roleBlock}>
          <Text style={styles.fieldLabel}>Masuk sebagai</Text>
          <View style={styles.roleSelector}>
            {LOGIN_ROLES.map((loginRole) => (
              <Pressable
                key={loginRole.value}
                accessibilityRole="radio"
                accessibilityState={{ selected: role === loginRole.value }}
                onPress={() => setRole(loginRole.value)}
                style={[
                  styles.roleOption,
                  role === loginRole.value && styles.selectedRoleOption,
                ]}
              >
                <Text
                  style={[
                    styles.roleOptionText,
                    role === loginRole.value && styles.selectedRoleText,
                  ]}
                >
                  {loginRole.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text
            style={[
              styles.roleHint,
              { color: role === "owner" ? "#6B2EEF" : "#89889A" },
            ]}
          >
            {role === "owner"
              ? "Kelola menu, meja, dan pesanan warungmu."
              : "Scan QR meja, pesan, lalu pantau pesananmu."}
          </Text>
        </View>

        {LOGIN_FIELDS.map((field) => (
          <View key={field.userName} style={styles.inputGroup}>
            <Text style={styles.fieldLabel}>{field.label}</Text>
            <TextInput
              accessibilityLabel={field.label}
              autoCapitalize={field.autoCapitalize}
              autoCorrect={field.autoCorrect}
              keyboardType={field.keyboardType}
              nativeID={`login-${field.userName}`}
              placeholder={field.placeholder}
              placeholderTextColor="#9A9AAF"
              secureTextEntry={field.secureTextEntry}
              selectionColor="#6B2EEF"
              style={styles.textInput}
              value={field.userName === "email" ? identifier : password}
              onChangeText={
                field.userName === "email" ? setIdentifier : setPassword
              }
            />
          </View>
        ))}

        <Text style={styles.passwordHint}>
          Lupa password? Hubungi pengelola kantin untuk reset akun.
        </Text>

        <Pressable
          accessibilityRole="button"
          disabled={isSubmitting}
          onPress={handleLogin}
          style={({ pressed }) => [
            styles.loginButton,
            pressed && styles.loginButtonPressed,
            isSubmitting && { opacity: 0.7 },
          ]}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <>
              <Text style={styles.loginButtonText}>
                {`Masuk sebagai ${role === "owner" ? "Owner" : "Customer"}`}
              </Text>
              <Text style={styles.loginButtonArrow}>→</Text>
            </>
          )}
        </Pressable>

        <View style={styles.signupPrompt}>
          <Text style={styles.signupText}>Belum punya akun? </Text>
          <Pressable
            onPress={() => router.push("/register")}
            accessibilityRole="button"
          >
            <Text style={styles.signupLink}>Daftar sekarang</Text>
          </Pressable>
        </View>
      </View>
    </AuthPageLayout>
  );
}
