import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import { useCart } from "@/features/cart/CartProvider";
import { resolveTableByCode } from "@/features/tables/api";
import { parseTableQr } from "@/features/tables/qr";
import { sendTableConnectedNotification } from "@/shared/lib/notificationService";
import type { SelectedTable } from "@/shared/types/db";

export default function ScanQRScreen() {
  const router = useRouter();
  const { cart, selectedTable, clearCart, setSelectedTable } = useCart();

  const [permission, requestPermission] = useCameraPermissions();
  const [torchOn, setTorchOn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const lockRef = useRef(false);

  const processQr = async (payload: string) => {
    if (lockRef.current) return;
    lockRef.current = true;
    setIsProcessing(true);
    setErrorMessage(null);

    let navigated = false;

    try {
      const code = parseTableQr(payload);
      if (!code) {
        throw new Error("QR tidak dikenali. Pastikan kamu memindai QR meja KantekMu.");
      }

      const table = await resolveTableByCode(code);
      if (!table) {
        throw new Error(
          `Meja dengan kode "${code}" tidak ditemukan atau sedang tidak aktif.`,
        );
      }

      const nextTable: SelectedTable = {
        id: table.id,
        tableNumber: table.table_number,
        qrIdentifier: table.qr_identifier,
      };

      // Scan ulang meja yang sama tidak perlu dialog; langsung kembali.
      if (selectedTable?.id === nextTable.id) {
        void sendTableConnectedNotification(nextTable.tableNumber);
        navigated = true;
        router.replace("/customer");
        return;
      }

      // Aturan: satu meja boleh discan berkali-kali dan tiap rombongan punya
      // pesanan sendiri. Pindah meja saat keranjang berisi harus dikonfirmasi.
      if (cart.length > 0) {
        const pindah = await konfirmasiPindahMeja(
          selectedTable?.tableNumber ?? null,
          nextTable.tableNumber,
          cart.reduce((total, item) => total + item.qty, 0),
        );
        if (!pindah) return;
        clearCart();
      }

      setSelectedTable(nextTable);
      void sendTableConnectedNotification(nextTable.tableNumber);
      navigated = true;
      router.replace("/customer");
    } catch (error) {
      console.error("Gagal memproses QR meja:", error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Kode QR meja gagal diproses. Coba lagi.",
      );
    } finally {
      // Saat sukses kita sudah pindah layar, jadi kunci tidak perlu dibuka.
      // Saat gagal/batal, beri jeda singkat sebelum kamera boleh scan lagi.
      if (!navigated) {
        setTimeout(() => {
          lockRef.current = false;
          setIsProcessing(false);
        }, 1200);
      }
    }
  };

  const closeScanner = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/customer");
    }
  };

  // ── Izin kamera ────────────────────────────────────────────────────────────
  if (!permission) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#FFF" />
        <Text style={styles.hint}>Menyiapkan kamera…</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <TouchableOpacity style={styles.closeButton} onPress={closeScanner}>
          <Feather name="x" size={22} color="#FFF" />
        </TouchableOpacity>

        <View style={styles.centered}>
          <Feather name="camera-off" size={56} color="#FFF" />
          <Text style={styles.permissionTitle}>Izin kamera dibutuhkan</Text>
          <Text style={styles.permissionText}>
            KantekMu memakai kamera hanya untuk memindai QR meja. Gambar tidak
            disimpan atau dikirim ke mana pun.
          </Text>

          {permission.canAskAgain ? (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => void requestPermission()}
            >
              <Text style={styles.primaryButtonText}>Izinkan Kamera</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.permissionText}>
              Izin ditolak permanen. Aktifkan lewat Pengaturan perangkat →
              Aplikasi → KantekMu → Kamera.
            </Text>
          )}
        </View>
      </View>
    );
  }

  // ── Kamera ─────────────────────────────────────────────────────────────────
  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torchOn}
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={
          isProcessing
            ? undefined
            : (result: BarcodeScanningResult) => void processQr(result.data)
        }
      />

      <View style={styles.overlay}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.closeButton} onPress={closeScanner}>
            <Feather name="x" size={22} color="#FFF" />
          </TouchableOpacity>
          <Text style={styles.title}>Scan QR Meja</Text>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => setTorchOn((value) => !value)}
          >
            <Feather
              name="zap"
              size={20}
              color={torchOn ? "#FACC15" : "#FFF"}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.middle}>
          <View style={styles.scanFrame}>
            <View style={[styles.corner, styles.cornerTopLeft]} />
            <View style={[styles.corner, styles.cornerTopRight]} />
            <View style={[styles.corner, styles.cornerBottomLeft]} />
            <View style={[styles.corner, styles.cornerBottomRight]} />
            {isProcessing && (
              <View style={styles.processing}>
                <ActivityIndicator color="#FFF" />
              </View>
            )}
          </View>
          <Text style={styles.hint}>
            Arahkan kamera ke QR yang ada di meja kamu
          </Text>
        </View>

        <View style={styles.bottom}>
          {errorMessage ? (
            <View style={styles.errorBox}>
              <Feather name="alert-circle" size={16} color="#FEE2E2" />
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : (
            <Text style={styles.helperText}>
              QR hanya berlaku untuk meja yang terdaftar di KantekMu.
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}

/**
 * Dialog konfirmasi pindah meja. Mengembalikan Promise<boolean> agar alur scan
 * bisa berhenti tanpa memindahkan keranjang.
 */
function konfirmasiPindahMeja(
  mejaLama: number | null,
  mejaBaru: number,
  jumlahItem: number,
): Promise<boolean> {
  const dari = mejaLama ? `Meja ${mejaLama}` : "meja sebelumnya";

  if (Platform.OS === "web") {
    if (typeof window === "undefined" || typeof window.confirm !== "function") {
      return Promise.resolve(true);
    }
    return Promise.resolve(
      window.confirm(
        `Kamu sedang di ${dari} dengan ${jumlahItem} item di keranjang.\n\n` +
          `Pindah ke Meja ${mejaBaru} akan mengosongkan keranjang. Lanjutkan?`,
      ),
    );
  }

  return new Promise((resolve) => {
    Alert.alert(
      "Pindah meja?",
      `Kamu sedang di ${dari} dengan ${jumlahItem} item di keranjang.\n\n` +
        `Pindah ke Meja ${mejaBaru} akan mengosongkan keranjang. Lanjutkan?`,
      [
        {
          text: "Batal",
          style: "cancel",
          onPress: () => resolve(false),
        },
        {
          text: "Pindah & kosongkan",
          style: "destructive",
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000" },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 16,
    backgroundColor: "#000",
  },
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 40,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  title: { color: "#FFF", fontSize: 17, fontWeight: "700" },
  middle: { alignItems: "center", gap: 24 },
  scanFrame: {
    width: 250,
    height: 250,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  corner: {
    position: "absolute",
    width: 40,
    height: 40,
    borderColor: "#FACC15",
  },
  cornerTopLeft: { top: 0, left: 0, borderTopWidth: 5, borderLeftWidth: 5, borderTopLeftRadius: 18 },
  cornerTopRight: { top: 0, right: 0, borderTopWidth: 5, borderRightWidth: 5, borderTopRightRadius: 18 },
  cornerBottomLeft: { bottom: 0, left: 0, borderBottomWidth: 5, borderLeftWidth: 5, borderBottomLeftRadius: 18 },
  cornerBottomRight: { bottom: 0, right: 0, borderBottomWidth: 5, borderRightWidth: 5, borderBottomRightRadius: 18 },
  processing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  hint: { color: "#FFF", fontSize: 15, textAlign: "center", marginTop: 12 },
  bottom: { minHeight: 64, justifyContent: "flex-end" },
  helperText: { color: "rgba(255, 255, 255, 0.75)", fontSize: 13, textAlign: "center" },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: "rgba(185, 28, 28, 0.9)",
    borderRadius: 12,
    padding: 12,
  },
  errorText: { color: "#FFF", fontSize: 13, flex: 1, lineHeight: 18 },
  permissionTitle: { color: "#FFF", fontSize: 20, fontWeight: "700", textAlign: "center" },
  permissionText: {
    color: "rgba(255, 255, 255, 0.8)",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
  },
  primaryButton: {
    backgroundColor: "#C2410C",
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 12,
    marginTop: 4,
  },
  primaryButtonText: { color: "#FFF", fontSize: 15, fontWeight: "700" },
});
