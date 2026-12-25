import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Feather } from "@expo/vector-icons";
import PageHeader from "@/components/PageHeader";
import { useAuth } from "@/context/AuthContext";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import {
  deleteStallImage,
  getStallAssetUrl,
  uploadStallImage,
} from "@/features/stalls/assets";
import type { MenuItem, OwnerWarung } from "@/shared/types/db";

export default function FormMenuScreen() {
  const { menuId } = useLocalSearchParams<{ menuId?: string }>(); // ada = edit, kosong = tambah
  const {
    owner,
    menu,
    loading: menuLoading,
    error: menuError,
  } = useCatalog();
  if (!owner) {
    return (
      <View style={styles.message}>
        <ActivityIndicator size="large" color="#D4A373" />
        <Text style={{ marginTop: 12 }}>Memuat data warung...</Text>
      </View>
    );
  }
  if (menuLoading) {
    return (
      <View style={styles.message}>
        <ActivityIndicator />
        <Text>Memuat menu...</Text>
      </View>
    );
  }
  if (menuError) {
    return (
      <View style={styles.message}>
        <Text>{menuError}</Text>
      </View>
    );
  }

  const menuLama = menuId
    ? menu[owner.warungId]?.find((item) => item.id === menuId)
    : undefined;
  if (menuId && !menuLama) {
    return (
      <View style={styles.message}>
        <Text>Menu yang ingin diedit tidak ditemukan.</Text>
      </View>
    );
  }

  return (
    <MenuForm
      key={menuLama?.id ?? "new"}
      owner={owner}
      menuLama={menuLama}
    />
  );
}

type PendingImage = { uri: string; width?: number };

function MenuForm({
  owner,
  menuLama,
}: {
  owner: OwnerWarung;
  menuLama?: MenuItem;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { tambahMenu, ubahMenu } = useCatalog();
  const [nama, setNama] = useState(menuLama?.name ?? "");
  const [harga, setHarga] = useState(menuLama ? String(menuLama.price) : "");

  const gambarLama = menuLama?.gambar ?? "";
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<PendingImage | null>(null);
  const [hapusGambar, setHapusGambar] = useState(false);
  const [memilih, setMemilih] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);

  const sibuk = memilih || menyimpan;
  const fotoTampil =
    previewUri ?? (hapusGambar ? null : getStallAssetUrl(gambarLama));

  const pilihFoto = async () => {
    if (sibuk) return;
    setMemilih(true);

    try {
      if (Platform.OS !== "web") {
        const permission =
          await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          Alert.alert(
            "Izin galeri diperlukan",
            "Izinkan akses galeri untuk memilih foto menu.",
          );
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.9,
      });

      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];

      setPendingImage({ uri: asset.uri, width: asset.width });
      setPreviewUri(asset.uri);
      setHapusGambar(false);
    } catch (error) {
      console.error("Gagal memilih foto menu:", error);
      Alert.alert(
        "Gagal memilih foto",
        error instanceof Error ? error.message : "Coba lagi.",
      );
    } finally {
      setMemilih(false);
    }
  };

  const hapusFoto = () => {
    setPendingImage(null);
    setPreviewUri(null);
    setHapusGambar(true);
  };

  // Cek isian, unggah foto (jika ada), lalu simpan sebagai menu baru/perubahan.
  const handleSimpan = async () => {
    if (sibuk) return;

    const hargaAngka = Number(harga);

    if (
      nama.trim() === "" ||
      !Number.isInteger(hargaAngka) ||
      hargaAngka <= 0
    ) {
      Alert.alert(
        "Data belum lengkap",
        "Nama menu dan harga wajib diisi dengan benar",
      );
      return;
    }

    setMenyimpan(true);
    let uploadedPath: string | null = null;

    try {
      let gambarFinal = hapusGambar ? "" : gambarLama;

      if (pendingImage) {
        if (!user) {
          throw new Error("Sesi login tidak ditemukan. Silakan masuk ulang.");
        }
        uploadedPath = await uploadStallImage(user.id, "menu", pendingImage);
        gambarFinal = uploadedPath;
      }

      const data = {
        name: nama.trim(),
        price: hargaAngka,
        gambar: gambarFinal,
      };

      if (menuLama) {
        await ubahMenu(owner.warungId, menuLama.id, data);
      } else {
        await tambahMenu(owner.warungId, data);
      }

      // Baris sudah menunjuk gambar baru (atau null), baru hapus aset lama.
      if (gambarLama && gambarLama !== gambarFinal) {
        await deleteStallImage(gambarLama);
      }

      router.back();
    } catch (error) {
      console.error("Gagal menyimpan menu:", error);
      // Jangan tinggalkan file yatim jika unggahan berhasil tetapi DB gagal.
      if (uploadedPath) {
        await deleteStallImage(uploadedPath);
      }
      Alert.alert(
        "Gagal menyimpan menu",
        error instanceof Error ? error.message : "Terjadi kesalahan database.",
      );
    } finally {
      setMenyimpan(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <PageHeader title={menuLama ? "Edit Menu" : "Tambah Menu"} />

      <View style={styles.form}>
        <Text style={styles.label}>Nama Menu</Text>
        <TextInput
          style={styles.input}
          value={nama}
          onChangeText={setNama}
          placeholder="Contoh: Nasi Goreng"
        />

        <Text style={styles.label}>Harga</Text>
        <TextInput
          style={styles.input}
          value={harga}
          onChangeText={setHarga}
          placeholder="Contoh: 15000"
          keyboardType="numeric"
        />

        <Text style={styles.label}>Foto Menu (opsional)</Text>
        {fotoTampil ? (
          <Image source={{ uri: fotoTampil }} style={styles.foto} />
        ) : (
          <View style={[styles.foto, styles.fotoKosong]}>
            <Feather name="image" size={28} color="#6B7280" />
            <Text style={styles.fotoKosongText}>Belum ada foto</Text>
          </View>
        )}

        <View style={styles.fotoAksi}>
          <TouchableOpacity
            style={[styles.fotoBtn, sibuk && styles.btnDisabled]}
            disabled={sibuk}
            onPress={() => void pilihFoto()}
          >
            {memilih ? (
              <ActivityIndicator color="#FFF" size="small" />
            ) : (
              <>
                <Feather name="image" size={16} color="#FFF" />
                <Text style={styles.fotoBtnText}>
                  {fotoTampil ? "Ganti Foto" : "Pilih dari Galeri"}
                </Text>
              </>
            )}
          </TouchableOpacity>

          {fotoTampil && (
            <TouchableOpacity
              style={[styles.hapusFotoBtn, sibuk && styles.btnDisabled]}
              disabled={sibuk}
              onPress={hapusFoto}
            >
              <Text style={styles.hapusFotoText}>Hapus Foto</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.hint}>
          Foto dipilih dari galeri, otomatis dikompres, lalu muncul di halaman
          menu customer.
        </Text>

        <TouchableOpacity
          style={[styles.simpanBtn, sibuk && styles.btnDisabled]}
          onPress={() => void handleSimpan()}
          disabled={sibuk}
        >
          {menyimpan ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <Text style={styles.simpanText}>Simpan</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FEFAE0" },
  message: { flex: 1, justifyContent: "center", alignItems: "center", gap: 12 },
  form: {
    marginHorizontal: 16,
    backgroundColor: "#E9EDC9",
    padding: 16,
    borderRadius: 8,
    marginBottom: 24,
  },
  label: { fontSize: 14, fontWeight: "600", marginBottom: 6 },
  input: { backgroundColor: "#FFF", borderRadius: 8, padding: 12, marginBottom: 16 },

  foto: {
    width: "100%",
    height: 190,
    borderRadius: 8,
    backgroundColor: "#FFF",
    marginBottom: 10,
  },
  fotoKosong: {
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#CCD5AE",
  },
  fotoKosongText: { color: "#6B7280", fontSize: 13 },
  fotoAksi: { flexDirection: "row", gap: 10, marginBottom: 8 },
  fotoBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: "#D4A373",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  fotoBtnText: { color: "#FFF", fontWeight: "700" },
  hapusFotoBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#B91C1C",
    alignItems: "center",
    justifyContent: "center",
  },
  hapusFotoText: { color: "#B91C1C", fontWeight: "700" },
  hint: {
    color: "#6B7280",
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 16,
  },
  btnDisabled: { opacity: 0.6 },
  simpanBtn: {
    backgroundColor: "#D4A373",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    minHeight: 48,
    justifyContent: "center",
  },
  simpanText: { color: "#FFF", fontWeight: "bold" },
});
