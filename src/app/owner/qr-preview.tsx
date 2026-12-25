import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useKeepAwake } from "expo-keep-awake";
import PageHeader from "@/components/PageHeader";
import TableQRCode from "@/components/TableQRCode";
import { useCatalog } from "@/features/catalog/CatalogProvider";
import { listTables } from "@/features/tables/api";
import { shareTablesPdf } from "@/features/tables/print";
import type { TableRow } from "@/shared/types/db";

export default function QRPreviewScreen() {
  const { owner } = useCatalog();
  const [tables, setTables] = useState<TableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Layar QR dipakai untuk dipindai orang lain: jangan sampai mati sendiri.
  useKeepAwake();

  // Terangkan layar selama halaman QR terbuka, lalu pulihkan saat unmount.
  useEffect(() => {
    let previous: number | null = null;

    if (Platform.OS === "web") return;

    void (async () => {
      try {
        const Brightness = await import("expo-brightness");
        if (!(await Brightness.isAvailableAsync())) return;
        previous = await Brightness.getBrightnessAsync();
        await Brightness.setBrightnessAsync(1);
      } catch (err) {
        console.warn("Tidak bisa mengatur kecerahan layar:", err);
      }
    })();

    return () => {
      void (async () => {
        try {
          const Brightness = await import("expo-brightness");
          if (previous === null) return;
          if (Platform.OS === "android") {
            await Brightness.restoreSystemBrightnessAsync();
          } else {
            await Brightness.setBrightnessAsync(previous);
          }
        } catch (err) {
          console.warn("Gagal memulihkan kecerahan layar:", err);
        }
      })();
    };
  }, []);

  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const next = await listTables();
        if (!active) return;
        setTables(next);
        setError(null);
      } catch (err) {
        console.error("Gagal memuat meja:", err);
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Daftar meja gagal dimuat.",
        );
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handlePrint = async () => {
    if (printing || tables.length === 0) return;
    setPrinting(true);
    try {
      const result = await shareTablesPdf(tables, owner?.namaWarung);
      if (result && Platform.OS !== "web") {
        Alert.alert(
          "PDF siap",
          `File PDF berisi ${tables.length} halaman QR dibuat. Pilih WhatsApp di dialog berbagi untuk mengirimkannya.`,
        );
      }
    } catch (err) {
      console.error("Gagal membuat PDF QR:", err);
      Alert.alert(
        "Gagal membuat PDF",
        err instanceof Error ? err.message : "Coba lagi beberapa saat.",
      );
    } finally {
      setPrinting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <PageHeader title="QR Meja" />

      <View style={styles.infoCard}>
        <Feather name="printer" size={20} color="#C2410C" />
        <Text style={styles.infoText}>
          Satu QR untuk satu meja, satu halaman A4. Cetak lalu tempel di meja.
          Layar ini tetap terang selama dibuka agar QR mudah dipindai.
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.printBtn, printing && styles.printBtnDisabled]}
        onPress={() => void handlePrint()}
        disabled={printing || loading || tables.length === 0}
      >
        {printing ? (
          <ActivityIndicator color="#FFF" />
        ) : (
          <>
            <Feather name="download" size={18} color="#FFF" />
            <Text style={styles.printText}>
              Buat PDF {tables.length > 0 ? `(${tables.length} halaman)` : ""}
            </Text>
          </>
        )}
      </TouchableOpacity>

      <Text style={styles.hint}>
        Setelah PDF dibuat, pilih WhatsApp di dialog berbagi. Setiap halaman
        berisi satu QR meja.
      </Text>

      {loading && <ActivityIndicator style={styles.loading} color="#C2410C" />}
      {error && <Text style={styles.error}>{error}</Text>}

      {tables.map((table) => (
        <View key={table.id} style={styles.card}>
          <TableQRCode
            tableNumber={table.table_number}
            identifier={table.qr_identifier}
          />
          <Text style={styles.code}>Kode: {table.qr_identifier}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FEFAE0" },
  content: { paddingBottom: 32 },
  infoCard: {
    marginHorizontal: 16,
    marginBottom: 12,
    flexDirection: "row",
    gap: 10,
    backgroundColor: "#FEF3C7",
    borderRadius: 8,
    padding: 14,
  },
  infoText: { flex: 1, color: "#92400E", fontSize: 13, lineHeight: 19 },
  printBtn: {
    marginHorizontal: 16,
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: "#C2410C",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  printBtnDisabled: { opacity: 0.6 },
  printText: { color: "#FFF", fontWeight: "700", fontSize: 15 },
  hint: {
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 8,
    color: "#6B7280",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
  loading: { marginTop: 24 },
  error: {
    marginHorizontal: 16,
    marginTop: 12,
    color: "#B91C1C",
    textAlign: "center",
  },
  card: {
    marginHorizontal: 16,
    marginTop: 16,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "#E9EDC9",
    alignItems: "center",
  },
  code: { marginTop: 8, color: "#6B7280", fontSize: 12 },
});
