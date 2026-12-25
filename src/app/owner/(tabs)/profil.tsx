import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import PageHeader from "@/components/PageHeader";
import PushTokenCard from "@/components/PushTokenCard";
import { useAuth } from "@/context/AuthContext";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import {
  deleteStallImage,
  getStallAssetUrl,
  uploadStallImage,
  type StallAssetKind,
} from "@/features/stalls/assets";
import {
  getStallByOwner,
  updateStallAssets,
  updateStallName,
} from "@/features/stalls/api";
import type { StallRow } from "@/shared/types/db";

type ImageSource = "library" | "camera";

export default function OwnerProfileScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { owner, refresh } = useCatalog();
  const userId = user?.id ?? null;
  const [stall, setStall] = useState<StallRow | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingName, setSavingName] = useState(false);
  const [busyKind, setBusyKind] = useState<StallAssetKind | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStall = useCallback(async () => {
    if (!userId) return null;
    const row = await getStallByOwner(userId);
    setStall(row);
    if (row) setName(row.name);
    return row;
  }, [userId]);

  useEffect(() => {
    let active = true;

    if (!userId) return;

    void (async () => {
      try {
        const row = await getStallByOwner(userId);
        if (!active) return;
        setStall(row);
        if (row) setName(row.name);
        setError(null);
      } catch (err) {
        console.error("Gagal memuat profil warung:", err);
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Profil warung gagal dimuat.",
        );
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [userId]);

  const simpanNama = async () => {
    if (!stall || savingName) return;
    if (!name.trim()) {
      Alert.alert("Nama warung kosong", "Isi nama warung terlebih dahulu.");
      return;
    }
    if (name.trim() === stall.name) return;

    setSavingName(true);
    try {
      const updated = await updateStallName(stall.id, name);
      setStall(updated);
      setName(updated.name);
      await refresh();
      Alert.alert("Tersimpan", "Nama warung berhasil diperbarui.");
    } catch (err) {
      Alert.alert(
        "Gagal menyimpan nama",
        err instanceof Error ? err.message : "Coba lagi.",
      );
    } finally {
      setSavingName(false);
    }
  };

  const pilihGambar = (kind: StallAssetKind) => {
    if (busyKind) return;

    Alert.alert(
      kind === "photo" ? "Foto Warung" : "Gambar QRIS",
      "Pilih sumber gambar.",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Galeri",
          onPress: () => void ambilDanUnggah(kind, "library"),
        },
        {
          text: "Kamera",
          onPress: () => void ambilDanUnggah(kind, "camera"),
        },
      ],
    );
  };

  const ambilDanUnggah = async (kind: StallAssetKind, source: ImageSource) => {
    if (!user || !stall || busyKind) return;

    try {
      const ImagePicker = await import("expo-image-picker");

      if (source === "camera") {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert(
            "Izin kamera diperlukan",
            "Izinkan akses kamera untuk memotret warung atau QRIS.",
          );
          return;
        }
      }

      const aspect: [number, number] = kind === "qris" ? [1, 1] : [4, 3];
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ["images"],
              allowsEditing: true,
              aspect,
              quality: 0.9,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ["images"],
              allowsEditing: true,
              aspect,
              quality: 0.9,
            });

      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];

      setBusyKind(kind);
      const path = await uploadStallImage(user.id, kind, {
        uri: asset.uri,
        width: asset.width,
      });

      const oldPath =
        kind === "photo" ? stall.image_path : stall.qris_image_path;
      const patch = {
        image_path: kind === "photo" ? path : stall.image_path,
        qris_image_path: kind === "qris" ? path : stall.qris_image_path,
      };

      const updated = await updateStallAssets(stall.id, patch);
      setStall(updated);
      await deleteStallImage(oldPath);
      await refresh();

      Alert.alert(
        "Tersimpan",
        kind === "photo"
          ? "Foto warung berhasil diperbarui."
          : "Gambar QRIS berhasil diperbarui. Customer akan melihatnya saat membayar.",
      );
    } catch (err) {
      console.error("Gagal mengunggah gambar warung:", err);
      Alert.alert(
        "Gagal mengunggah gambar",
        err instanceof Error ? err.message : "Coba lagi.",
      );
    } finally {
      setBusyKind(null);
    }
  };

  const handleLogout = () => {
    Alert.alert("Keluar", "Apakah kamu yakin ingin keluar?", [
      { text: "Batal", style: "cancel" },
      {
        text: "Keluar",
        style: "destructive",
        onPress: () => {
          void (async () => {
            await signOut();
            router.replace("/");
          })();
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#D4A373" />
        <Text style={styles.loadingText}>Memuat profil warung...</Text>
      </View>
    );
  }

  if (!owner || !stall) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>
          {error ?? "Data warung tidak ditemukan."}
        </Text>
        <TouchableOpacity
          style={styles.retryBtn}
          onPress={() => {
            setLoading(true);
            void loadStall()
              .catch(() => {})
              .finally(() => setLoading(false));
          }}
        >
          <Text style={styles.retryText}>Coba lagi</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const photoUrl = getStallAssetUrl(stall.image_path);
  const qrisUrl = getStallAssetUrl(stall.qris_image_path);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <PageHeader title="Profil Warung" showBack={false} />

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Identitas</Text>
        <Text style={styles.label}>Nama Warung</Text>
        <TextInput
          accessibilityLabel="Nama Warung"
          autoCapitalize="words"
          onChangeText={setName}
          placeholder="Contoh: Warung Bu Siti"
          style={styles.input}
          value={name}
        />
        <TouchableOpacity
          style={[styles.button, savingName && styles.buttonDisabled]}
          disabled={savingName}
          onPress={() => void simpanNama()}
        >
          <Text style={styles.buttonText}>
            {savingName ? "Menyimpan..." : "Simpan Nama"}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Foto Warung</Text>
        {photoUrl ? (
          <Image source={{ uri: photoUrl }} style={styles.photo} />
        ) : (
          <View style={[styles.photo, styles.placeholder]}>
            <Feather name="image" size={28} color="#6B7280" />
            <Text style={styles.placeholderText}>Belum ada foto</Text>
          </View>
        )}
        <TouchableOpacity
          style={[styles.button, busyKind && styles.buttonDisabled]}
          disabled={busyKind !== null}
          onPress={() => pilihGambar("photo")}
        >
          {busyKind === "photo" ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <Text style={styles.buttonText}>
              {photoUrl ? "Ganti Foto Warung" : "Unggah Foto Warung"}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>QRIS Pembayaran</Text>
        <Text style={styles.help}>
          Unggah gambar QRIS milik warungmu. Customer melihat gambar ini di
          keranjang dan halaman pesanan, lalu owner mengonfirmasi pembayaran
          secara manual.
        </Text>
        {qrisUrl ? (
          <Image
            source={{ uri: qrisUrl }}
            resizeMode="contain"
            style={styles.qris}
          />
        ) : (
          <View style={[styles.qris, styles.placeholder]}>
            <Feather name="credit-card" size={28} color="#6B7280" />
            <Text style={styles.placeholderText}>QRIS belum diunggah</Text>
          </View>
        )}
        <TouchableOpacity
          style={[styles.button, busyKind && styles.buttonDisabled]}
          disabled={busyKind !== null}
          onPress={() => pilihGambar("qris")}
        >
          {busyKind === "qris" ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <Text style={styles.buttonText}>
              {qrisUrl ? "Ganti Gambar QRIS" : "Unggah Gambar QRIS"}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      <PushTokenCard />

      <TouchableOpacity
        style={styles.logoutBtn}
        onPress={() => void handleLogout()}
      >
        <Feather name="log-out" size={18} color="#FFF" />
        <Text style={styles.logoutText}>Keluar</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FEFAE0" },
  content: { paddingBottom: 32 },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FEFAE0",
    padding: 24,
  },
  loadingText: { marginTop: 12, color: "#6B7280" },
  errorText: { color: "#B91C1C", textAlign: "center" },
  retryBtn: {
    marginTop: 16,
    backgroundColor: "#D4A373",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryText: { color: "#FFF", fontWeight: "700" },

  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 16,
    borderRadius: 8,
    backgroundColor: "#E9EDC9",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#242238",
    marginBottom: 12,
  },
  label: { fontSize: 13, fontWeight: "600", marginBottom: 6 },
  input: {
    minHeight: 48,
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: "#FFF",
    marginBottom: 12,
  },
  button: {
    minHeight: 46,
    borderRadius: 8,
    backgroundColor: "#D4A373",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: "#FFF", fontWeight: "700" },

  photo: {
    width: "100%",
    height: 180,
    borderRadius: 8,
    backgroundColor: "#FFF",
    marginBottom: 12,
  },
  qris: {
    width: "100%",
    height: 260,
    borderRadius: 8,
    backgroundColor: "#FFF",
    marginBottom: 12,
  },
  placeholder: {
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#CCD5AE",
  },
  placeholderText: { color: "#6B7280", fontSize: 13 },
  help: {
    color: "#6B7280",
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
  },

  logoutBtn: {
    marginHorizontal: 16,
    marginTop: 4,
    backgroundColor: "#C2410C",
    borderRadius: 8,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  logoutText: { color: "#FFF", fontWeight: "700" },
});
