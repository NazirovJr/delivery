// Dastras: the merchant's own staff logins for this app (list, add, remove).
import { ADD_STAFF, REMOVE_STAFF } from "@/lib/apollo/mutations/store-menu.mutation";
import { STORE_STAFF } from "@/lib/apollo/queries/store-menu.query";
import { useApptheme } from "@/lib/context/theme.context";
import { ApolloError, useMutation, useQuery } from "@apollo/client";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { showMessage } from "react-native-flash-message";

interface IStaff {
  _id: string;
  username: string;
  name: string;
  isMe: boolean;
}

export default function StaffScreen() {
  const { appTheme } = useApptheme();
  const { t } = useTranslation();
  const tabBarHeight = useBottomTabBarHeight();
  const { data, loading, refetch } = useQuery<{ storeStaff: IStaff[] }>(STORE_STAFF, {
    fetchPolicy: "cache-and-network",
  });
  const onError = (e: ApolloError) =>
    showMessage({ message: e.graphQLErrors[0]?.message ?? t("Something went wrong"), type: "danger" });
  const refetchStaff = { refetchQueries: [{ query: STORE_STAFF }], awaitRefetchQueries: true, onError };
  const [addStaff, { loading: adding }] = useMutation(ADD_STAFF, refetchStaff);
  const [removeStaff] = useMutation(REMOVE_STAFF, refetchStaff);
  const [form, setForm] = useState({ username: "", name: "", password: "" });

  const color = { color: appTheme.fontMainColor };
  const muted = { color: appTheme.fontSecondColor };
  const input = [styles.input, { borderColor: appTheme.borderLineColor, color: appTheme.fontMainColor }];

  const onAdd = () => {
    if (!form.username.trim() || form.password.length < 8) {
      return showMessage({ message: t("Enter a login and a password of at least 8 characters"), type: "warning" });
    }
    addStaff({ variables: { ...form, username: form.username.trim() } }).then((res) => {
      if (!res.data) return;
      setForm({ username: "", name: "", password: "" });
      showMessage({ message: t("Login created. Give it to your staff member."), type: "success" });
    });
  };

  const onRemove = (s: IStaff) =>
    Alert.alert(t("Remove login?"), `${s.name || s.username}`, [
      { text: t("Cancel"), style: "cancel" },
      { text: t("Remove"), style: "destructive", onPress: () => removeStaff({ variables: { id: s._id } }) },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: appTheme.themeBackground }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: tabBarHeight + 24 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => refetch()} />}
      >
        <Text style={[muted, { marginBottom: 12 }]}>
          {t("Everyone on this list can sign in to this app and take orders for your place.")}
        </Text>
        {(data?.storeStaff ?? []).map((s) => (
          <View key={s._id} style={[styles.card, styles.row, { borderColor: appTheme.borderLineColor }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, color]}>{s.name || s.username}</Text>
              <Text style={muted}>
                {s.username}
                {s.isMe ? ` · ${t("you")}` : ""}
              </Text>
            </View>
            {s.isMe ? null : (
              <TouchableOpacity onPress={() => onRemove(s)} style={[styles.smallBtn, { borderColor: appTheme.error }]}>
                <Text style={{ color: appTheme.error }}>{t("Remove")}</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}

        <View style={[styles.card, { borderColor: appTheme.borderLineColor, marginTop: 8 }]}>
          <Text style={[styles.h2, color]}>{t("New staff login")}</Text>
          <TextInput style={input} placeholder={t("Login")} placeholderTextColor={appTheme.fontSecondColor}
            autoCapitalize="none" autoCorrect={false} value={form.username}
            onChangeText={(username) => setForm((f) => ({ ...f, username }))} />
          <TextInput style={input} placeholder={t("Name")} placeholderTextColor={appTheme.fontSecondColor}
            value={form.name} onChangeText={(name) => setForm((f) => ({ ...f, name }))} />
          <TextInput style={input} placeholder={t("Password (at least 8 characters)")}
            placeholderTextColor={appTheme.fontSecondColor} secureTextEntry autoCapitalize="none"
            value={form.password} onChangeText={(password) => setForm((f) => ({ ...f, password }))} />
          <TouchableOpacity disabled={adding} onPress={onAdd} style={[styles.btn, { backgroundColor: appTheme.primary }]}>
            <Text style={styles.btnText}>{adding ? "…" : t("Create login")}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 18, fontWeight: "700", marginBottom: 8 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, marginBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 16, fontWeight: "600" },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 8, fontSize: 15 },
  btn: { borderRadius: 8, paddingVertical: 12, alignItems: "center" },
  smallBtn: { borderRadius: 8, borderWidth: 1, paddingVertical: 6, paddingHorizontal: 12 },
  btnText: { color: "#000", fontWeight: "600" },
});
