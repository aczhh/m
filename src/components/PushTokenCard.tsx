import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useAuth } from "@/context/AuthContext";
import { sendTestLocalNotification } from "@/shared/lib/notificationService";

const STATUS_META: Record<
  string,
  { label: string; bg: string; fg: string }
> = {
  registered: { label: "Aktif", bg: "#D1FAE5", fg: "#047857" },
  emulator: { label: "Emulator", bg: "#FEF3C7", fg: "#92400E" },
  "permission-denied": {
    label: "Izin Ditolak",
    bg: "#FEE2E2",
    fg: "#B91C1C",
  },
  "missing-project-id": {
    label: "Project ID Kosong",
    bg: "#FEF3C7",
    fg: "#92400E",
  },
  "unsupported-web": { label: "Web", bg: "#E5E7EB", fg: "#374151" },
  error: { label: "Gagal", bg: "#FEE2E2", fg: "#B91C1C" },
  idle: { label: "Menunggu", bg: "#E5E7EB", fg: "#374151" },
};

export default function PushTokenCard() {
  const {
    role,
    pushToken,
    pushTokenStatus,
    pushTokenMessage,
    isRegisteringPush,
    refreshPushToken,
  } = useAuth();
  const [copied, setCopied] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  const meta = STATUS_META[pushTokenStatus] ?? STATUS_META.idle;

  const handleCopy = async () => {
    if (!pushToken) return;
    await Clipboard.setStringAsync(pushToken);
    setCopied(true);
    Alert.alert(
      "Token disalin",
      "ExponentPushToken sudah disalin ke clipboard. Kamu bisa menempelkannya di expo.dev/notifications untuk pengujian.",
    );
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRefresh = async () => {
    const result = await refreshPushToken();
    if (result.status === "registered") {
      Alert.alert("Berhasil", "ExponentPushToken berhasil diperbarui.");
    }
    // Status error / emulator / izin ditolak sudah menampilkan Alert asli
    // langsung dari registerForPushNotificationsAsync() dan teks di layar.
  };

  const handleTestLocal = async () => {
    setSendingTest(true);
    try {
      const id = await sendTestLocalNotification(role);
      if (!id) {
        Alert.alert(
          "Notifikasi tidak terkirim",
          "Pastikan izin notifikasi sudah aktif di perangkat kamu.",
        );
        return;
      }
      Alert.alert(
        "Uji dijadwalkan",
        "Notifikasi lokal akan muncul dalam 2 detik. Ketuk notifikasinya untuk menguji deep linking.",
      );
    } catch (error) {
      Alert.alert(
        "Gagal mengirim uji",
        error instanceof Error ? error.message : "Coba lagi.",
      );
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Feather name="bell" size={16} color="#C2410C" />
          <Text style={styles.sectionTitle}>Notifikasi & Push Token</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: meta.bg }]}>
          <Text style={[styles.badgeText, { color: meta.fg }]}>
            {meta.label}
          </Text>
        </View>
      </View>

      <Text style={styles.help}>
        Token ini adalah alamat unik perangkatmu agar server (atau Expo Push
        Tool) bisa mengirim notifikasi jarak jauh ke HP ini.
      </Text>

      {pushToken ? (
        <View style={styles.tokenBox}>
          <Text selectable style={styles.tokenText}>
            {pushToken}
          </Text>
          <TouchableOpacity
            style={styles.copyBtn}
            onPress={() => void handleCopy()}
          >
            <Feather
              name={copied ? "check" : "copy"}
              size={14}
              color="#FFF"
            />
            <Text style={styles.copyBtnText}>
              {copied ? "Tersalin" : "Salin"}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>
            {pushTokenMessage ??
              "Push token belum tersedia. Tekan tombol Perbarui Token di bawah."}
          </Text>
        </View>
      )}

      {pushToken && pushTokenMessage && pushTokenStatus !== "registered" && (
        <Text style={styles.noteText}>{pushTokenMessage}</Text>
      )}

      <View style={styles.actionsRow}>
        <TouchableOpacity
          style={[
            styles.actionBtn,
            styles.secondaryBtn,
            isRegisteringPush && styles.disabled,
          ]}
          disabled={isRegisteringPush}
          onPress={() => void handleRefresh()}
        >
          {isRegisteringPush ? (
            <ActivityIndicator size="small" color="#242238" />
          ) : (
            <>
              <Feather name="refresh-cw" size={14} color="#242238" />
              <Text style={styles.secondaryBtnText}>Perbarui Token</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.actionBtn,
            styles.primaryBtn,
            sendingTest && styles.disabled,
          ]}
          disabled={sendingTest}
          onPress={() => void handleTestLocal()}
        >
          {sendingTest ? (
            <ActivityIndicator size="small" color="#FFF" />
          ) : (
            <>
              <Feather name="send" size={14} color="#FFF" />
              <Text style={styles.primaryBtnText}>Uji Lokal (2 dtk)</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 16,
    borderRadius: 8,
    backgroundColor: "#E9EDC9",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#242238",
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  help: {
    color: "#6B7280",
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 10,
  },
  tokenBox: {
    backgroundColor: "#FFF",
    borderRadius: 8,
    padding: 12,
    gap: 10,
    marginBottom: 10,
  },
  tokenText: {
    fontSize: 12,
    color: "#242238",
    fontFamily: "monospace",
  },
  copyBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#C2410C",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
  },
  copyBtnText: {
    color: "#FFF",
    fontSize: 12,
    fontWeight: "700",
  },
  emptyBox: {
    backgroundColor: "#FEF3C7",
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
  },
  emptyText: {
    color: "#92400E",
    fontSize: 12,
    lineHeight: 18,
  },
  noteText: {
    color: "#92400E",
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 10,
  },
  actionsRow: {
    flexDirection: "row",
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  secondaryBtn: {
    backgroundColor: "#CCD5AE",
  },
  secondaryBtnText: {
    color: "#242238",
    fontSize: 12,
    fontWeight: "700",
  },
  primaryBtn: {
    backgroundColor: "#D4A373",
  },
  primaryBtnText: {
    color: "#FFF",
    fontSize: 12,
    fontWeight: "700",
  },
  disabled: {
    opacity: 0.6,
  },
});
