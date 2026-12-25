import { useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import { useOrders } from "@/features/orders/OrdersProvider";
import { useAuth } from "@/context/AuthContext";
import { formatOrderTime, formatRupiah } from "@/shared/lib/format";
import PageHeader from "@/components/PageHeader";

export default function OwnerBerandaScreen() {
  const router = useRouter();
  const { owner, menu } = useCatalog();
  const { pesanan, refresh } = useOrders();
  const { signOut } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  if (!owner) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#D4A373" />
        <Text style={styles.loadingText}>Memuat data warung...</Text>
      </View>
    );
  }

  const pesananTerbaru = pesanan.slice(0, 3);
  const jumlahPesanan = pesanan.length;
  const jumlahMenu = (menu[owner.warungId] ?? []).length;
  const pesananBelumLunas = pesanan.filter(
    (order) => order.payment?.status !== "paid",
  ).length;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
    router.replace("/");
  };

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
      }
    >
      <PageHeader title="Beranda" showBack={false} />

      <View style={styles.welcomeCard}>
        <Text style={{ color: "#6B7280" }}>Selamat datang,</Text>
        <Text style={styles.namaWarung}>{owner.namaWarung}</Text>
      </View>

      <TouchableOpacity
        style={styles.qrBtn}
        onPress={() => router.push("/owner/qr-preview")}
      >
        <View style={styles.qrBtnIcon}>
          <Feather name="maximize" size={20} color="#FFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.qrBtnTitle}>Cetak QR Meja</Text>
          <Text style={styles.qrBtnSub}>
            Unduh PDF 10 halaman, bagikan ke WhatsApp
          </Text>
        </View>
        <Feather name="chevron-right" size={20} color="#FFF" />
      </TouchableOpacity>

      <View style={styles.statRow}>
        <TouchableOpacity
          style={styles.statBox}
          onPress={() => router.push("/owner/pesanan")}
        >
          <Text style={styles.statAngka}>{jumlahPesanan}</Text>
          <Text style={styles.statLabel}>Pesanan Masuk</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.statBox}
          onPress={() => router.push("/owner/menu")}
        >
          <Text style={styles.statAngka}>{jumlahMenu}</Text>
          <Text style={styles.statLabel}>Menu</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.paymentCard}>
        <Text style={styles.paymentLabel}>Belum lunas</Text>
        <Text style={styles.paymentAngka}>{pesananBelumLunas}</Text>
        <Text style={styles.paymentHint}>
          Pesanan dengan QRIS menunggu konfirmasi
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Pesanan Terbaru</Text>

      {pesananTerbaru.length === 0 && (
        <Text style={styles.emptyText}>Belum ada pesanan masuk</Text>
      )}

      {pesananTerbaru.map((order) => (
        <View key={order.id} style={styles.pesananCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.pesananTitle}>Pesanan #{order.id}</Text>
            <Text style={styles.pesananSub}>
              {order.items.reduce((sum, item) => sum + item.quantity, 0)} item •{" "}
              {formatOrderTime(order.createdAt)}
            </Text>
            <Text style={styles.pesananTotal}>
              {formatRupiah(order.total)}
            </Text>
          </View>
          <View style={styles.mejaBadge}>
            <Text style={styles.mejaText}>Meja {order.tableNumber}</Text>
          </View>
        </View>
      ))}

      {pesanan.length > 3 && (
        <TouchableOpacity onPress={() => router.push("/owner/pesanan")}>
          <Text style={styles.lihatSemua}>Lihat semua pesanan →</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <Text style={styles.logoutText}>Keluar</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FEFAE0" },
  loadingScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FEFAE0",
  },
  loadingText: { marginTop: 12, color: "#6B7280" },

  welcomeCard: {
    marginHorizontal: 16,
    backgroundColor: "#E9EDC9",
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
  },
  namaWarung: { fontSize: 20, fontWeight: "700" },

  qrBtn: {
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: "#C2410C",
    borderRadius: 8,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  qrBtnIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },
  qrBtnTitle: { color: "#FFF", fontWeight: "700", fontSize: 15 },
  qrBtnSub: { color: "#FFEDD5", fontSize: 12, marginTop: 2 },

  statRow: {
    marginHorizontal: 16,
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: "#CCD5AE",
    padding: 16,
    borderRadius: 8,
    alignItems: "center",
  },
  statAngka: { fontSize: 28, fontWeight: "bold", color: "#C2410C" },
  statLabel: { fontSize: 14, fontWeight: "600" },

  paymentCard: {
    marginHorizontal: 16,
    backgroundColor: "#FEF3C7",
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
  },
  paymentLabel: { color: "#92400E", fontSize: 13, fontWeight: "600" },
  paymentAngka: {
    color: "#B45309",
    fontSize: 28,
    fontWeight: "bold",
    marginTop: 2,
  },
  paymentHint: { color: "#92400E", fontSize: 12, marginTop: 2 },

  sectionTitle: {
    marginHorizontal: 16,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
  },
  emptyText: { textAlign: "center", marginBottom: 12, color: "#6B7280" },
  pesananCard: {
    marginHorizontal: 16,
    backgroundColor: "#E9EDC9",
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  pesananTitle: { fontSize: 16, fontWeight: "700", color: "#C2410C" },
  pesananSub: { color: "#6B7280", fontSize: 12, marginTop: 2 },
  pesananTotal: { fontWeight: "700", marginTop: 4 },
  mejaBadge: {
    backgroundColor: "#D4A373",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  mejaText: { color: "#FFF", fontWeight: "bold" },
  lihatSemua: {
    marginHorizontal: 16,
    marginBottom: 12,
    textAlign: "center",
    color: "#C2410C",
    fontWeight: "600",
  },

  logoutBtn: {
    marginHorizontal: 16,
    backgroundColor: "#D4A373",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    marginBottom: 24,
  },
  logoutText: { color: "#FFF", fontWeight: "bold" },
});
