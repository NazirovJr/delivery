// Dastras: the merchant's own staff logins for this app (list, add, remove).
import { ADD_STAFF, REMOVE_STAFF } from "@/lib/apollo/mutations/store-menu.mutation";
import { STORE_STAFF } from "@/lib/apollo/queries/store-menu.query";
import { roleErrorText } from "@/lib/utils/methods/role-access";
import { Button, Card, Chip, DText, useDastras } from "@/lib/ui/dastras";
import { TextField } from "@/lib/ui/useable-components";
import { ApolloError, useMutation, useQuery } from "@apollo/client";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  View,
} from "react-native";
import { showMessage } from "react-native-flash-message";

interface IStaff {
  _id: string;
  username: string;
  name: string;
  isMe: boolean;
  role?: string | null;
}

export default function StaffScreen() {
  const { c } = useDastras();
  const { t } = useTranslation();
  const tabBarHeight = useBottomTabBarHeight();
  const { data, loading, refetch } = useQuery<{ storeStaff: IStaff[] }>(STORE_STAFF, {
    fetchPolicy: "cache-and-network",
  });
  const onError = (e: ApolloError) =>
    showMessage({ message: roleErrorText(e.graphQLErrors[0]?.message, t), type: "danger" });
  const refetchStaff = { refetchQueries: [{ query: STORE_STAFF }], awaitRefetchQueries: true, onError };
  const [addStaff, { loading: adding }] = useMutation(ADD_STAFF, refetchStaff);
  const [removeStaff] = useMutation(REMOVE_STAFF, refetchStaff);
  const [form, setForm] = useState({ username: "", name: "", password: "", role: "STAFF" });

  const onAdd = () => {
    if (!form.username.trim() || form.password.length < 8) {
      return showMessage({ message: t("Enter a login and a password of at least 8 characters"), type: "warning" });
    }
    addStaff({ variables: { ...form, username: form.username.trim() } }).then((res) => {
      if (!res.data) return;
      setForm({ username: "", name: "", password: "", role: "STAFF" });
      showMessage({ message: t("Login created. Give it to your staff member."), type: "success" });
    });
  };

  const onRemove = (s: IStaff) =>
    Alert.alert(t("Remove login?"), `${s.name || s.username}`, [
      { text: t("Cancel"), style: "cancel" },
      { text: t("Remove"), style: "destructive", onPress: () => removeStaff({ variables: { id: s._id } }) },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: tabBarHeight + 24, gap: 12 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={() => refetch()} />}
      >
        <DText color="inkMuted">
          {t("Everyone on this list can sign in to this app and take orders for your place.")}
        </DText>
        {(data?.storeStaff ?? []).map((s) => (
          <Card key={s._id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <DText variant="h3">{s.name || s.username}</DText>
              <DText variant="caption" color="inkMuted">
                {t(s.role === "OWNER" ? "Owner" : "Staff member")} · {s.username}
                {s.isMe ? ` · ${t("you")}` : ""}
              </DText>
            </View>
            {s.isMe ? null : (
              <Button label={t("Remove")} variant="danger" size="sm" onPress={() => onRemove(s)} />
            )}
          </Card>
        ))}

        <Card style={{ gap: 12, marginTop: 8 }}>
          <DText variant="h2">{t("New staff login")}</DText>
          <TextField placeholder={t("Staff login")} autoCapitalize="none" autoCorrect={false} value={form.username}
            onChangeText={(username) => setForm((f) => ({ ...f, username }))} />
          <TextField placeholder={t("Name")} value={form.name}
            onChangeText={(name) => setForm((f) => ({ ...f, name }))} />
          <TextField placeholder={t("Password (at least 8 characters)")} secureTextEntry autoCapitalize="none"
            value={form.password} onChangeText={(password) => setForm((f) => ({ ...f, password }))} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["STAFF", "OWNER"] as const).map((r) => (
              <Chip
                key={r}
                label={t(r === "OWNER" ? "Owner" : "Staff member")}
                selected={form.role === r}
                onPress={() => setForm((f) => ({ ...f, role: r }))}
              />
            ))}
          </View>
          <Button label={t("Create login")} variant="primary" size="lg" block loading={adding} onPress={onAdd} />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
