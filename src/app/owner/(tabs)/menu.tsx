import { useState } from "react";
import { useRouter } from "expo-router";
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, Alert, ActivityIndicator, RefreshControl } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import {
  deleteStallImage,
  getStallAssetUrl,
} from "@/features/stalls/assets";
import PageHeader from "@/components/PageHeader";

export default function OwnerMenuScreen() {
  const router = useRouter();
  const { owner, menu, loading, error, hapusMenu, refresh } = useCatalog();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  if (!owner) {
    if (loading) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#D4A373" />
          <Text style={styles.loadingText}>Memuat menu warung...</Text>
        </View>
      );
    }
    return (
      <View style={styles.centered}>
        <Text style={styles.loadingText}>{error ?? "Data warung tidak ditemukan."}</Text>
      </View>
    );
  }

  const daftarMenu = menu[owner.warungId] ?? [];

  // Tanya dulu sebelum menghapus
  const handleHapus = (menuId: string, nama: string, gambar?: string) => {
    Alert.alert("Hapus Menu", `Yakin ingin menghapus ${nama}?`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Hapus",
        style: "destructive",
        onPress: () => {
          void hapusMenu(owner.warungId, menuId)
            .then(() => deleteStallImage(gambar))
            .catch((err: unknown) => {
              console.error("Gagal menghapus menu:", err);
              Alert.alert(
                "Gagal menghapus menu",
                err instanceof Error ? err.message : "Terjadi kesalahan database.",
              );
            });
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
      }
    >
      <PageHeader title="Kelola Menu" showBack={false} />
      <TouchableOpacity
        style={styles.tambahBtn}
        onPress={() => router.push("/owner/form-menu")}
      >
        <Feather name="plus" size={18} color="#FFF" />
        <Text style={styles.tambahText}>Tambah Menu</Text>
      </TouchableOpacity>

      {loading && <Text style={styles.emptyText}>Memuat menu...</Text>}
      {error && <Text style={styles.emptyText}>{error}</Text>}

      {!loading && !error && daftarMenu.length === 0 && (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>Belum ada menu</Text>
          <Text style={styles.emptyHint}>
            Tambahkan menu pertamamu lewat tombol di atas.
          </Text>
        </View>
      )}

      {/* Loop daftar menu */}
      {daftarMenu.map((m) => (
        <View key={m.id} style={styles.card}>
          {getStallAssetUrl(m.gambar) ? (
            <Image
              source={{ uri: getStallAssetUrl(m.gambar) as string }}
              style={styles.foto}
            />
          ) : (
            <View style={[styles.foto, styles.fotoKosong]}>
              <Feather name="image" size={24} color="#6B7280" />
            </View>
          )}

          <View style={styles.info}>
            <Text style={styles.menuName}>{m.name}</Text>
            <Text style={{ color: "#C2410C" }}>Rp {m.price}</Text>
          </View>

          <TouchableOpacity
            style={styles.aksiBtn}
            onPress={() =>
              router.push({
                pathname: "/owner/form-menu",
                params: { menuId: m.id },
              })
            }
          >
            <Feather name="edit-2" size={16} color="#FFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.aksiBtn}
            onPress={() => handleHapus(m.id, m.name, m.gambar)}
          >
            <Feather name="trash-2" size={16} color="#FFF" />
          </TouchableOpacity>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FEFAE0" },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FEFAE0",
  },
  loadingText: { marginTop: 12, color: "#6B7280", textAlign: "center" },
  emptyText: { textAlign: "center", marginTop: 24, color: "#6B7280" },
  emptyHint: { textAlign: "center", marginTop: 6, color: "#9CA3AF", fontSize: 12 },
  emptyBox: { alignItems: "center", marginVertical: 16 },

  tambahBtn: { marginHorizontal: 16, marginBottom: 12, backgroundColor: "#D4A373", padding: 12, borderRadius: 8, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6 },
  tambahText: { color: "#FFF", fontWeight: "bold" },

  card: { marginHorizontal: 16, backgroundColor: "#E9EDC9", padding: 12, borderRadius: 8, marginBottom: 12, flexDirection: "row", alignItems: "center" },
  foto: { width: 56, height: 56, borderRadius: 8 },
  fotoKosong: { backgroundColor: "#CCD5AE", justifyContent: "center", alignItems: "center" },
  info: { flex: 1, marginLeft: 12 },
  menuName: { fontSize: 16, fontWeight: "600" },
  aksiBtn: { backgroundColor: "#D4A373", padding: 8, borderRadius: 8, marginLeft: 8 },
});
