import { useMutation, useQuery } from "@apollo/client";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, ScrollView, View } from "react-native";

import { DISPATCH_SETTINGS, SET_DISPATCH_SETTINGS } from "@/lib/apollo/documents";
import { useAuth } from "@/lib/context/auth";
import { Loading, Screen, TextField } from "@/lib/ui/common";
import { AppBar, Button, DText, OptionRow, SectionHead, space } from "@/lib/ui/dastras";
import { Language, LANGUAGES, setAppLanguage } from "@/i18next";

const MODES = ["SELF", "RECOMMEND", "AUTO"] as const;
const LANGUAGE_NAMES: Record<Language, string> = { ru: "Русский", tg: "Тоҷикӣ", en: "English" };

export default function Settings() {
  const { t, i18n } = useTranslation();
  const { me, can, signOut } = useAuth();
  const canDispatch = can("settings");

  const { data, loading } = useQuery(DISPATCH_SETTINGS, { skip: !canDispatch, fetchPolicy: "cache-and-network" });
  const [mode, setMode] = useState<string>("SELF");
  const [phone, setPhone] = useState("");
  const [load, setLoad] = useState("2");
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const s = data?.dispatchSettings;
    if (!s) return;
    setMode(s.mode);
    setPhone(s.officePhone ?? "");
    setLoad(String(s.maxRiderLoad));
    setDirty(false);
  }, [data]);

  const [save, saving] = useMutation(SET_DISPATCH_SETTINGS, {
    onCompleted: () => { setDirty(false); Alert.alert(t("settings.saved")); },
    onError: (e) => Alert.alert(e.graphQLErrors?.[0]?.message || t("common.error")),
  });
  const maxLoad = parseInt(load, 10);
  const submit = () =>
    void save({ variables: { mode, officePhone: phone.trim(), maxRiderLoad: Number.isFinite(maxLoad) && maxLoad > 0 ? maxLoad : undefined } });
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); setDirty(true); };

  const confirmSignOut = () =>
    Alert.alert(t("settings.signOutConfirm"), undefined, [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("settings.signOut"), style: "destructive", onPress: () => void signOut() },
    ]);

  return (
    <Screen>
      <AppBar title={t("settings.title")} subtitle={me?.name || me?.username} style={{ paddingHorizontal: space[4] }} />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[8] }} keyboardShouldPersistTaps="handled">
        {canDispatch ? (
          loading && !data ? (
            <Loading />
          ) : (
            <>
              <SectionHead title={t("settings.dispatch")} />
              {MODES.map((m) => (
                <OptionRow
                  key={m}
                  title={t(`settings.mode${m}`)}
                  sub={t(`settings.mode${m}Desc`)}
                  checked={mode === m}
                  onPress={() => edit(setMode)(m)}
                />
              ))}
              <View style={{ gap: space[1] }}>
                <DText variant="bodyStrong">{t("settings.officePhone")}</DText>
                <TextField value={phone} onChangeText={edit(setPhone)} keyboardType="phone-pad" placeholder="+992" />
                <DText variant="caption" color="inkMuted">{t("settings.officePhoneHint")}</DText>
              </View>
              <View style={{ gap: space[1] }}>
                <DText variant="bodyStrong">{t("settings.maxLoad")}</DText>
                <TextField value={load} onChangeText={edit((v: string) => setLoad(v.replace(/\D/g, "")))} keyboardType="number-pad" />
                <DText variant="caption" color="inkMuted">{t("settings.maxLoadHint")}</DText>
              </View>
              <Button label={t("settings.save")} variant="primary" size="lg" block disabled={!dirty} loading={saving.loading} onPress={submit} />
            </>
          )
        ) : null}

        <SectionHead title={t("settings.language")} />
        {LANGUAGES.map((l) => (
          <OptionRow key={l} title={LANGUAGE_NAMES[l]} checked={i18n.language === l} onPress={() => void setAppLanguage(l)} />
        ))}

        <SectionHead title={t("settings.account")} />
        <Button label={t("settings.signOut")} variant="danger" block onPress={confirmSignOut} />
      </ScrollView>
    </Screen>
  );
}
