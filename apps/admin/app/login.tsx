import { ApolloError, useMutation } from "@apollo/client";
import * as SecureStore from "expo-secure-store";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";

import { TOKEN_KEY } from "@/lib/apollo";
import { OFFICE_LOGIN } from "@/lib/apollo/documents";
import { useAuth } from "@/lib/context/auth";
import { Screen, TextField } from "@/lib/ui/common";
import { Button, DText, space, Wordmark } from "@/lib/ui/dastras";
import { registerForPush } from "@/lib/utils/push";

export default function Login() {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [login] = useMutation(OFFICE_LOGIN, { fetchPolicy: "no-cache" });

  const message = (e: ApolloError) => {
    const code = String(e.graphQLErrors?.[0]?.extensions?.code ?? "");
    if (code === "FORBIDDEN") return t("login.forbidden");
    if (code === "TOO_MANY_REQUESTS" || code === "RATE_LIMITED") return t("login.tooMany");
    if (e.graphQLErrors?.length) return t("login.invalid");
    return t("common.error");
  };

  const submit = async () => {
    if (!username.trim() || !password) return setError(t("login.required"));
    setError("");
    setBusy(true);
    try {
      // A stale or expired token from an earlier session must not ride along with the login.
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      const notificationToken = await registerForPush();
      const { data } = await login({
        variables: { username: username.trim(), password, notificationToken },
        context: { headers: { authorization: "" } },
      });
      const result = data?.officeLogin;
      if (result) await signIn(result.token, result.me);
    } catch (e) {
      setError(message(e as ApolloError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: space[6], gap: space[4] }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ alignItems: "center", marginBottom: space[4] }}>
            <Wordmark size="lg" />
            <DText variant="bodyLg" color="inkMuted" style={{ marginTop: space[2] }}>{t("login.subtitle")}</DText>
          </View>
          <TextField
            value={username}
            onChangeText={setUsername}
            placeholder={t("login.username")}
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="username"
          />
          <TextField
            value={password}
            onChangeText={setPassword}
            placeholder={t("login.password")}
            secureTextEntry
            textContentType="password"
            onSubmitEditing={submit}
          />
          {error ? <DText variant="caption" color="danger">{error}</DText> : null}
          <Button label={t("login.signIn")} variant="primary" size="lg" block loading={busy} onPress={submit} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
