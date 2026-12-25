import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useCart } from "@/features/cart/CartProvider";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import { useOrders } from "@/features/orders/OrdersProvider";
import { formatRupiah } from "@/shared/lib/format";
import PageHeader from "@/components/PageHeader";

export default function CartScreen() {
  const router = useRouter();
  const { cart, ubahJumlah, clearCart, cancelCartReminder, selectedTable } =
    useCart();
  const { warungList } = useCatalog();
  const { checkout } = useOrders();
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Kelompokkan per warung (pakai id, bukan nama, supaya warung bernama sama
  // tetap terpisah).
  const daftarWarung = cart.reduce<
    { id: string; nama: string; items: typeof cart }[]
  >((groups, item) => {
    const existing = groups.find((group) => group.id === item.warungId);
    if (existing) {
      existing.items.push(item);
    } else {
      groups.push({ id: item.warungId, nama: item.warung, items: [item] });
    }
    return groups;
  }, []);

  const hitungTotal = () =>
    cart.reduce((sum, item) => sum + item.price * item.qty, 0);

  const jumlahItem = cart.reduce((sum, item) => sum + item.qty, 0);

  const kirimPesanan = async () => {
    if (!selectedTable) return;

    setIsSubmitting(true);
    try {
      const ringkasan = await checkout(selectedTable, cart);
      const total = ringkasan.reduce((sum, order) => sum + order.total, 0);

      await cancelCartReminder();
      clearCart();
      Alert.alert(
        "Pesanan terkirim",
        `Total ${formatRupiah(total)} untuk Meja ${
          selectedTable.tableNumber
        }.\n\nPembayaran QRIS masih menunggu konfirmasi owner. Kamu bisa memantau statusnya di halaman Pesanan.`,
        [
          {
            text: "Lihat Pesanan",
            onPress: () => router.replace("/customer/orders"),
          },
        ],
      );
    } catch (error) {
      console.error("Checkout gagal:", error);
      Alert.alert(
        "Checkout gagal",
        error instanceof Error
          ? error.message
          : "Pesanan tidak bisa dikirim. Coba lagi.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckout = () => {
    if (!selectedTable) {
      Alert.alert(
        "Scan meja dulu",
        "Kamu perlu memindai QR di meja sebelum mengirim pesanan.",
        [
          { text: "Batal", style: "cancel" },
          {
            text: "Scan QR",
            onPress: () => router.push("/customer/scan-qr"),
          },
        ],
      );
      return;
    }

    if (cart.length === 0) return;

    Alert.alert(
      "Kirim pesanan?",
      `${jumlahItem} item untuk Meja ${selectedTable.tableNumber}, total ${formatRupiah(
        hitungTotal(),
      )}.\n\nPembayaran QRIS akan berstatus menunggu konfirmasi owner.`,
      [
        { text: "Batal", style: "cancel" },
        { text: "Kirim", onPress: () => void kirimPesanan() },
      ],
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <PageHeader
          title={
            selectedTable
              ? `Keranjang (Meja ${selectedTable.tableNumber})`
              : "Keranjang"
          }
        />

        {cart.length === 0 && (
          <Text style={styles.emptyText}>Keranjang masih kosong</Text>
        )}

        {daftarWarung.map((warung) => {
          const qrisImageUrl = warungList.find(
            (item) => item.id === warung.id,
          )?.qrisImageUrl;

          return (
            <View key={warung.id} style={styles.card}>
              <View style={styles.warungHeader}>
                <Feather name="shopping-bag" size={16} color="#C2410C" />
                <Text style={styles.warungName}>{warung.nama}</Text>
              </View>

              {warung.items.map((item) => (
                <View key={item.id} style={styles.itemRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.itemPrice}>
                      {formatRupiah(item.price * item.qty)}
                    </Text>
                  </View>

                  <View style={styles.qtyBox}>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => ubahJumlah(item.id, -1)}
                    >
                      <Text style={styles.qtyBtnText}>-</Text>
                    </TouchableOpacity>
                    <Text style={styles.qtyText}>{item.qty}</Text>
                    <TouchableOpacity
                      style={styles.qtyBtn}
                      onPress={() => ubahJumlah(item.id, 1)}
                    >
                      <Text style={styles.qtyBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              <View style={styles.qrisBox}>
                <Text style={styles.qrisLabel}>Pembayaran QRIS</Text>
                {qrisImageUrl ? (
                  <Image
                    source={{ uri: qrisImageUrl }}
                    resizeMode="contain"
                    style={styles.qrisImage}
                  />
                ) : (
                  <Text style={styles.qrisEmpty}>
                    Owner belum mengunggah gambar QRIS. Bayar langsung ke owner
                    sambil tunjukkan halaman pesanan.
                  </Text>
                )}
                <Text style={styles.qrisHint}>
                  Status pembayaran “menunggu konfirmasi owner” setelah pesanan
                  dikirim. Owner yang menandai lunas.
                </Text>
              </View>
            </View>
          );
        })}

        {cart.length > 0 && (
          <View style={styles.infoBox}>
            <Feather name="info" size={16} color="#92400E" />
            <Text style={styles.infoText}>
              Total dibayar sesuai harga di database. Setelah pesanan dikirim,
              status pembayaran QRIS menjadi “menunggu konfirmasi owner”.
            </Text>
          </View>
        )}
      </ScrollView>

      {cart.length > 0 && (
        <View style={styles.footer}>
          <View>
            <Text style={styles.totalLabel}>{jumlahItem} item</Text>
            <Text style={styles.totalText}>
              Total: {formatRupiah(hitungTotal())}
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.payBtn,
              isSubmitting && styles.payBtnDisabled,
            ]}
            onPress={handleCheckout}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.payBtnText}>Bayar QRIS</Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FEFAE0" },
  scrollContent: { paddingBottom: 16 },
  emptyText: { textAlign: "center", marginTop: 24, color: "#6B7280" },

  card: {
    marginHorizontal: 16,
    backgroundColor: "#E9EDC9",
    padding: 16,
    marginBottom: 12,
    borderRadius: 8,
  },
  warungHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  warungName: { fontSize: 14, fontWeight: "700", color: "#C2410C" },
  itemRow: { flexDirection: "row", alignItems: "center", paddingVertical: 6 },
  itemName: { fontSize: 16, fontWeight: "600" },
  itemPrice: { color: "#C2410C", marginTop: 2 },

  qtyBox: { flexDirection: "row", alignItems: "center" },
  qtyBtn: {
    backgroundColor: "#D4A373",
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  qtyBtnText: { color: "#FFF", fontWeight: "bold", fontSize: 16 },
  qtyText: { marginHorizontal: 12, fontWeight: "600" },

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
  qrisEmpty: {
    marginTop: 6,
    color: "#92400E",
    fontSize: 12,
    lineHeight: 18,
  },
  qrisHint: {
    marginTop: 6,
    color: "#6B7280",
    fontSize: 11,
    lineHeight: 16,
  },

  infoBox: {
    marginHorizontal: 16,
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#FEF3C7",
    borderRadius: 8,
    padding: 12,
  },
  infoText: { flex: 1, color: "#92400E", fontSize: 12, lineHeight: 18 },

  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderTopWidth: 1,
    borderColor: "#D4A373",
    backgroundColor: "#FEFAE0",
  },
  totalLabel: { color: "#6B7280", fontSize: 12 },
  totalText: { fontWeight: "bold", fontSize: 16 },
  payBtn: {
    backgroundColor: "#C2410C",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 8,
    minWidth: 120,
    alignItems: "center",
  },
  payBtnDisabled: { opacity: 0.6 },
  payBtnText: { color: "#FFF", fontWeight: "bold" },
});
