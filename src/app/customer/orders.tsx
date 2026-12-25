import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { useOrders } from "@/features/orders/OrdersProvider";
import { formatOrderTime, formatRupiah } from "@/shared/lib/format";
import type { OrderItemDetail } from "@/shared/types/db";
import PageHeader from "@/components/PageHeader";

export default function ActiveOrdersScreen() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const highlightedOrderId = orderId ? String(orderId) : null;
  const {
    pesanan,
    isLoading,
    error,
    refresh,
    konfirmasiDiterima,
  } = useOrders();
  const [refreshing, setRefreshing] = useState(false);
  const [busyItemId, setBusyItemId] = useState<number | null>(null);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const terimaItem = async (itemId: number) => {
    setBusyItemId(itemId);
    try {
      await konfirmasiDiterima(itemId);
    } catch (err) {
      Alert.alert(
        "Gagal memperbarui",
        err instanceof Error ? err.message : "Status pesanan gagal diubah.",
      );
    } finally {
      setBusyItemId(null);
    }
  };

  const handleKonfirmasiDiterima = (item: OrderItemDetail) => {
    Alert.alert(
      "Konfirmasi makanan",
      `Apakah ${item.menuName} sudah diantarkan ke meja kamu?`,
      [
        { text: "Belum", style: "cancel" },
        {
          text: "Sudah terima",
          onPress: () => void terimaItem(item.id),
        },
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
      <PageHeader title="Pesanan Aktif" />

      {isLoading && pesanan.length === 0 && (
        <ActivityIndicator style={{ marginTop: 24 }} color="#C2410C" />
      )}

      {error && <Text style={styles.errorText}>{error}</Text>}

      {!isLoading && !error && pesanan.length === 0 && (
        <Text style={styles.emptyText}>
          Belum ada pesanan. Scan QR meja lalu pilih menu.
        </Text>
      )}

      {pesanan.map((order) => {
        const namaWarung = order.items[0]?.stallName ?? "Warung";
        const sudahLunas = order.payment?.status === "paid";
        const isHighlighted = highlightedOrderId === String(order.id);

        return (
          <View key={order.id} style={styles.pesananBox}>
            <View
              style={[
                styles.pesananHeader,
                isHighlighted && styles.pesananHeaderHighlighted,
              ]}
            >
              <Text style={styles.pesananHeaderText}>
                Pesanan #{order.id}
                {isHighlighted ? " (Notifikasi)" : ""}
              </Text>
              <Text style={styles.pesananHeaderText}>
                Meja {order.tableNumber}
              </Text>
            </View>

            <View
              style={[styles.card, isHighlighted && styles.cardHighlighted]}
            >
              <View style={styles.cardHeader}>
                <Feather name="shopping-bag" size={16} color="#C2410C" />
                <Text style={styles.warungText}>{namaWarung}</Text>
                <Text style={styles.waktuText}>
                  {formatOrderTime(order.createdAt)}
                </Text>
              </View>

              {order.items.map((item) => {
                const sudahDiterima = item.status === "delivered";
                return (
                  <View key={item.id} style={styles.itemRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.menuText}>
                        {item.menuName} × {item.quantity}
                      </Text>
                      <Text style={styles.itemPrice}>
                        {formatRupiah(item.unitPrice * item.quantity)}
                      </Text>
                      <Text
                        style={[
                          styles.statusText,
                          sudahDiterima
                            ? styles.statusDelivered
                            : styles.statusPending,
                        ]}
                      >
                        {sudahDiterima
                          ? "Diterima"
                          : "Menunggu diantar"}
                      </Text>
                    </View>

                    {sudahDiterima ? (
                      <View style={styles.doneBadge}>
                        <Feather name="check" size={14} color="#FFF" />
                        <Text style={styles.doneBadgeText}>Diterima</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.confirmBtn}
                        onPress={() => handleKonfirmasiDiterima(item)}
                        disabled={busyItemId === item.id}
                      >
                        {busyItemId === item.id ? (
                          <ActivityIndicator size="small" color="#FFF" />
                        ) : (
                          <Text style={styles.confirmBtnText}>Terima</Text>
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}

              <View style={styles.cardFooter}>
                <View
                  style={[
                    styles.paymentBadge,
                    sudahLunas ? styles.paymentPaid : styles.paymentPending,
                  ]}
                >
                  <Text
                    style={[
                      styles.paymentText,
                      sudahLunas && styles.paymentTextPaid,
                    ]}
                  >
                    {sudahLunas
                      ? "Pembayaran lunas"
                      : "Menunggu konfirmasi owner"}
                  </Text>
                </View>
                <Text style={styles.total}>
                  {formatRupiah(order.total)}
                </Text>
              </View>

              {!sudahLunas && order.stallQrisImageUrl && (
                <View style={styles.qrisBox}>
                  <Text style={styles.qrisLabel}>
                    Scan QRIS {namaWarung}
                  </Text>
                  <Image
                    source={{ uri: order.stallQrisImageUrl }}
                    resizeMode="contain"
                    style={styles.qrisImage}
                  />
                  <Text style={styles.qrisHint}>
                    Tunjukkan bukti pembayaran ke owner. Status berubah setelah
                    owner mengonfirmasi.
                  </Text>
                </View>
              )}
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FEFAE0" },
  emptyText: { textAlign: "center", marginTop: 24, color: "#6B7280" },
  errorText: {
    textAlign: "center",
    marginHorizontal: 16,
    marginTop: 16,
    color: "#B91C1C",
  },

  pesananBox: { marginBottom: 8 },
  pesananHeader: {
    marginHorizontal: 16,
    marginBottom: 8,
    backgroundColor: "#D4A373",
    padding: 8,
    borderRadius: 8,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  pesananHeaderText: { color: "#FFF", fontWeight: "bold", fontSize: 16 },
  pesananHeaderHighlighted: { backgroundColor: "#C2410C" },

  card: {
    marginHorizontal: 16,
    backgroundColor: "#E9EDC9",
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
  },
  cardHighlighted: {
    borderWidth: 2,
    borderColor: "#C2410C",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    borderBottomWidth: 1,
    borderColor: "#CCD5AE",
    paddingBottom: 8,
  },
  warungText: {
    marginLeft: 8,
    fontSize: 14,
    fontWeight: "700",
    color: "#C2410C",
    flex: 1,
  },
  waktuText: { fontSize: 12, color: "#6B7280" },

  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  menuText: { fontSize: 16, fontWeight: "600" },
  itemPrice: { fontSize: 13, color: "#C2410C", marginTop: 2 },
  statusText: { fontSize: 12, marginTop: 4 },
  statusDelivered: { color: "#059669" },
  statusPending: { color: "#DC2626" },

  confirmBtn: {
    backgroundColor: "#D4A373",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    minWidth: 64,
    alignItems: "center",
  },
  confirmBtnText: { color: "#FFF", fontWeight: "bold", fontSize: 12 },
  doneBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#059669",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  doneBadgeText: {
    color: "#FFF",
    fontWeight: "bold",
    fontSize: 12,
    marginLeft: 4,
  },

  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderColor: "#CCD5AE",
    gap: 8,
  },
  paymentBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  paymentPending: { backgroundColor: "#FEF3C7" },
  paymentPaid: { backgroundColor: "#D1FAE5" },
  paymentText: { fontSize: 11, fontWeight: "700", color: "#92400E" },
  paymentTextPaid: { color: "#047857" },
  total: { fontWeight: "bold", fontSize: 16 },

  qrisBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: "#CCD5AE",
  },
  qrisLabel: { fontSize: 13, fontWeight: "700", color: "#92400E" },
  qrisImage: {
    width: "100%",
    height: 220,
    marginTop: 8,
    borderRadius: 8,
    backgroundColor: "#FFF",
  },
  qrisHint: {
    marginTop: 6,
    color: "#6B7280",
    fontSize: 11,
    lineHeight: 16,
  },
});
