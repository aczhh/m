import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import { useOrders } from "@/features/orders/OrdersProvider";
import { formatOrderTime, formatRupiah } from "@/shared/lib/format";
import PageHeader from "@/components/PageHeader";

export default function OwnerPesananScreen() {
  const { owner } = useCatalog();
  const {
    pesanan,
    isLoading,
    error,
    refresh,
    konfirmasiPembayaran,
  } = useOrders();
  const [refreshing, setRefreshing] = useState(false);
  const [busyPaymentId, setBusyPaymentId] = useState<number | null>(null);

  if (!owner) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#D4A373" />
        <Text style={styles.loadingText}>Memuat pesanan masuk...</Text>
      </View>
    );
  }

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const konfirmasi = async (paymentId: number) => {
    setBusyPaymentId(paymentId);
    try {
      await konfirmasiPembayaran(paymentId);
      Alert.alert("Pembayaran dikonfirmasi", "Status pesanan kini lunas.");
    } catch (err) {
      Alert.alert(
        "Gagal konfirmasi",
        err instanceof Error ? err.message : "Pembayaran gagal dikonfirmasi.",
      );
    } finally {
      setBusyPaymentId(null);
    }
  };

  const handleKonfirmasiPembayaran = (paymentId: number) => {
    Alert.alert(
      "Konfirmasi pembayaran",
      "Pastikan uang QRIS sudah masuk sebelum menandai lunas.",
      [
        { text: "Batal", style: "cancel" },
        { text: "Sudah masuk", onPress: () => void konfirmasi(paymentId) },
      ],
    );
  };

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
      }
    >
      <PageHeader title="Pesanan Masuk" showBack={false} />

      {isLoading && pesanan.length === 0 && (
        <ActivityIndicator style={{ marginTop: 24 }} color="#C2410C" />
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}

      {!isLoading && !error && pesanan.length === 0 && (
        <Text style={styles.emptyText}>
          Belum ada pesanan masuk. Pesanan baru akan muncul otomatis.
        </Text>
      )}

      {pesanan.map((order) => {
        const sudahLunas = order.payment?.status === "paid";

        return (
          <View key={order.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Pesanan #{order.id}</Text>
              <View style={styles.mejaBadge}>
                <Text style={styles.mejaText}>
                  Meja {order.tableNumber}
                </Text>
              </View>
            </View>

            {order.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemText}>
                    {item.menuName} × {item.quantity}
                  </Text>
                  {item.notes ? (
                    <Text style={styles.catatan}>
                      Catatan: {item.notes}
                    </Text>
                  ) : null}
                </View>
                <Text
                  style={[
                    styles.itemStatus,
                    item.status === "delivered"
                      ? styles.itemDelivered
                      : styles.itemPending,
                  ]}
                >
                  {item.status === "delivered" ? "Diterima" : "Diproses"}
                </Text>
              </View>
            ))}

            <View style={styles.paymentRow}>
              <View
                style={[
                  styles.paymentBadge,
                  sudahLunas ? styles.paymentPaid : styles.paymentPending,
                ]}
              >
                <Feather
                  name={sudahLunas ? "check-circle" : "clock"}
                  size={12}
                  color={sudahLunas ? "#047857" : "#92400E"}
                />
                <Text
                  style={[
                    styles.paymentText,
                    sudahLunas && styles.paymentTextPaid,
                  ]}
                >
                  {sudahLunas
                    ? "QRIS lunas"
                    : "QRIS menunggu konfirmasi"}
                </Text>
              </View>

              {order.payment && !sudahLunas && (
                <TouchableOpacity
                  style={styles.confirmBtn}
                  onPress={() =>
                    handleKonfirmasiPembayaran(order.payment!.id)
                  }
                  disabled={busyPaymentId === order.payment.id}
                >
                  {busyPaymentId === order.payment.id ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={styles.confirmBtnText}>
                      Konfirmasi lunas
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.cardFooter}>
              <Text style={styles.waktu}>{formatOrderTime(order.createdAt)}</Text>
              <Text style={styles.total}>{formatRupiah(order.total)}</Text>
            </View>
          </View>
        );
      })}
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
  emptyText: { textAlign: "center", marginTop: 24, color: "#6B7280" },
  errorText: {
    textAlign: "center",
    marginHorizontal: 16,
    marginTop: 16,
    color: "#B91C1C",
  },

  card: {
    marginHorizontal: 16,
    backgroundColor: "#E9EDC9",
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
    borderBottomWidth: 1,
    borderColor: "#CCD5AE",
    paddingBottom: 8,
  },
  cardTitle: { fontSize: 16, fontWeight: "700", color: "#C2410C" },
  mejaBadge: {
    backgroundColor: "#D4A373",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  mejaText: { color: "#FFF", fontWeight: "bold" },

  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
    gap: 8,
  },
  itemText: { fontSize: 16, fontWeight: "600" },
  catatan: { fontSize: 12, color: "#6B7280" },
  itemStatus: { fontSize: 11, fontWeight: "700" },
  itemDelivered: { color: "#047857" },
  itemPending: { color: "#B45309" },

  paymentRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: "#CCD5AE",
    gap: 8,
  },
  paymentBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  paymentPending: { backgroundColor: "#FEF3C7" },
  paymentPaid: { backgroundColor: "#D1FAE5" },
  paymentText: { fontSize: 11, fontWeight: "700", color: "#92400E" },
  paymentTextPaid: { color: "#047857" },
  confirmBtn: {
    backgroundColor: "#C2410C",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  confirmBtnText: { color: "#FFF", fontWeight: "700", fontSize: 12 },

  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
  },
  waktu: { color: "#6B7280" },
  total: { fontWeight: "bold", fontSize: 16 },
});
