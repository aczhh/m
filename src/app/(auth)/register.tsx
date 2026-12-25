import AuthPageLayout from "@/components/AuthPageLayout";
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

type RegisterRole = "owner" | "customer";

type RegisterField = {
  id: string;
  label: string;
  placeholder: string;
  keyboardType?: TextInputProps["keyboardType"];
  secureTextEntry?: boolean;
  autoCapitalize?: TextInputProps["autoCapitalize"];
  autoCorrect?: boolean;
};

const REGISTER_FIELDS: RegisterField[] = [
  {
    id: "username",
    label: "Username",
    placeholder: "Buat username",
    keyboardType: "default",
    autoCapitalize: "none",
    autoCorrect: false,
  },
  {
    id: "password",
    label: "Password",
    placeholder: "Buat password (min. 8 karakter)",
    keyboardType: "default",
    autoCapitalize: "none",
    secureTextEntry: true,
    autoCorrect: false,
  },
  {
    id: "email",
    label: "E-mail",
    placeholder: "Masukkan E-mail",
    keyboardType: "email-address",
    autoCapitalize: "none",
    autoCorrect: false,
  },
];

const REGISTER_ROLES: { value: RegisterRole; label: string }[] = [
  { value: "owner", label: "Owner" },
  { value: "customer", label: "Customer" },
];

export default function RegisterScreen() {
  const router = useRouter();

  const [role, setRole] = useState<RegisterRole>("customer");

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleRegister = async () => {
    if (isSubmitting) return;

    // Validasi lokal sederhana
    if (!username.trim()) {
      Alert.alert("Registrasi gagal", "Username wajib diisi.");
      return;
    }
    if (!email.trim()) {
      Alert.alert("Registrasi gagal", "Email wajib diisi.");
      return;
    }
    if (!password.trim()) {
      Alert.alert("Registrasi gagal", "Password wajib diisi.");
      return;
    }
    if (password.length < 8) {
      Alert.alert("Registrasi gagal", "Password minimal 8 karakter.");
      return;
    }

    setIsSubmitting(true);

    try {
      // Daftarkan akun ke Supabase Auth dengan data tambahan (username & role).
      // Role asli tetap ditulis server-side oleh trigger `handle_new_user` ke
      // public.profiles; metadata hanya dipakai sebagai input awal.
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            username: username.trim(),
            role,
          },
        },
      });

      if (error) {
        throw error;
      }

      // Supabase mengirim email konfirmasi; beri tahu user.
      if (data.user && !data.session) {
        Alert.alert(
          "Berhasil",
          "Akun berhasil dibuat! Cek email kamu untuk konfirmasi akun sebelum masuk.",
          [{ text: "OK", onPress: () => router.replace("/login") }],
        );
      } else {
        // Jika email confirmation dinonaktifkan, langsung kembali ke login.
        Alert.alert("Berhasil", "Akun berhasil dibuat.", [
          { text: "OK", onPress: () => router.replace("/login") },
        ]);
      }
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat mendaftar.";
      Alert.alert("Registrasi gagal", message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthPageLayout screenID="register-screen" panelID="register-form-panel">
      <View style={styles.formContent}>
        <View>
          <Text style={styles.eyebrow}>GABUNG BERSAMA KAMI</Text>
          <Text style={styles.title}>Mulai Perjalananmu!</Text>
          <Text style={styles.subtitle}>
            Buat akun untuk menikmati kemudahan memesan makanan di Kantin Teknik
            bersama KantekMu.
          </Text>

          <View style={styles.roleBlock}>
            <Text style={styles.fieldLabel}>Daftar sebagai</Text>
            <View style={styles.roleSelector}>
              {REGISTER_ROLES.map((registerRole) => (
                <Pressable
                  key={registerRole.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: role === registerRole.value }}
                  onPress={() => setRole(registerRole.value)}
                  style={[
                    styles.roleOption,
                    role === registerRole.value && styles.selectedRoleOption,
                  ]}
                >
                  <Text
                    style={[
                      styles.roleOptionText,
                      role === registerRole.value && styles.selectedRoleText,
                    ]}
                  >
                    {registerRole.label}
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
                ? "Daftarkan warungmu dan mulai kelola menu serta pesanan."
                : "Buat akun dan nikmati kemudahan memesan makanan di kantin."}
            </Text>
          </View>
        </View>

        {REGISTER_FIELDS.map((field) => (
          <View key={field.id} style={styles.inputGroup}>
            <Text style={styles.fieldLabel}>{field.label}</Text>
            <TextInput
              accessibilityLabel={field.label}
              autoCapitalize={field.autoCapitalize}
              autoCorrect={field.autoCorrect}
              keyboardType={field.keyboardType}
              nativeID={`register-${field.id}`}
              placeholder={field.placeholder}
              placeholderTextColor="#9A9AAF"
              secureTextEntry={field.secureTextEntry}
              selectionColor="#6B2EEF"
              style={styles.textInput}
              value={
                field.id === "username"
                  ? username
                  : field.id === "email"
                    ? email
                    : password
              }
              onChangeText={(value) => {
                if (field.id === "username") setUsername(value);
                else if (field.id === "email") setEmail(value);
                else setPassword(value);
              }}
            />
          </View>
        ))}

        <Pressable
          style={({ pressed }) => [
            styles.loginButton,
            pressed && styles.loginButtonPressed,
            isSubmitting && { opacity: 0.7 },
          ]}
          onPress={handleRegister}
          disabled={isSubmitting}
          accessibilityRole="button"
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.loginButtonText}>Daftar</Text>
          )}
        </Pressable>

        <View style={styles.signupPrompt}>
          <Text style={styles.signupText}>Sudah punya akun?</Text>
          <Pressable
            onPress={() => router.replace("/login")}
            accessibilityRole="button"
          >
            <Text style={styles.signupLink}>Masuk sekarang</Text>
          </Pressable>
        </View>
      </View>
    </AuthPageLayout>
  );
}
