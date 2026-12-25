import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import PageHeader from "@/components/PageHeader";
import PushTokenCard from "@/components/PushTokenCard";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/features/cart/CartProvider";

export default function CustomerProfileScreen() {
  const router = useRouter();
  const { user, profile, signOut } = useAuth();
  const { nomorMeja } = useCart();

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

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <PageHeader title="Profil Saya" />

      <View style={styles.card}>
        <View style={styles.avatarRow}>
          <View style={styles.avatar}>
            <Feather name="user" size={24} color="#C2410C" />
          </View>
          <View style={styles.infoCol}>
            <Text style={styles.username}>
              {profile?.username ?? "Customer"}
            </Text>
            <Text style={styles.email}>{user?.email ?? "-"}</Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaChip}>
            <Feather name="shield" size={13} color="#242238" />
            <Text style={styles.metaText}>
              {profile?.role === "owner" ? "Owner" : "Customer"}
            </Text>
          </View>
          <View style={styles.metaChip}>
            <Feather name="map-pin" size={13} color="#242238" />
            <Text style={styles.metaText}>
              {nomorMeja ? `Meja ${nomorMeja}` : "Belum scan meja"}
            </Text>
          </View>
        </View>
      </View>

      <PushTokenCard />

      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <Feather name="log-out" size={18} color="#FFF" />
        <Text style={styles.logoutText}>Keluar</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FEFAE0" },
  content: { paddingBottom: 32 },
  card: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 16,
    borderRadius: 8,
    backgroundColor: "#E9EDC9",
  },
  avatarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#FEFAE0",
    alignItems: "center",
    justifyContent: "center",
  },
  infoCol: { flex: 1 },
  username: { fontSize: 17, fontWeight: "700", color: "#242238" },
  email: { fontSize: 13, color: "#6B7280", marginTop: 2 },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 14,
  },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#CCD5AE",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  metaText: { fontSize: 12, fontWeight: "600", color: "#242238" },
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
