// Core
import { StatusBar } from "expo-status-bar";
import { Formik } from "formik";
import { useEffect, useMemo, useState } from "react";

// React Native
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";

// Dastras kit
import {
  Atlas,
  Button,
  Chip,
  ChipRow,
  DText,
  Icon,
  SheetRibbon,
  Wordmark,
  radius,
  type,
  useDastras,
} from "@/lib/ui/dastras";

// Schemas
import { SignInSchema } from "@/lib/utils/schema";
import { useTranslation } from "react-i18next";

// Hooks
import useLogin from "@/lib/hooks/useLogin";

// Interface
import { useApolloClient } from "@apollo/client";
import { ILoginInitialValues } from "@/lib/utils/interfaces";
import { useRiderMode } from "@/lib/context/global/rider-mode.context";
import { RIDER_SERVER_MODES, RiderServerMode } from "@/lib/mode/rider-mode";

const multiVendorDemoCredentials: ILoginInitialValues = {
  username:
    process.env.EXPO_PUBLIC_MULTI_VENDOR_RIDER_DEMO_USERNAME ??
    (__DEV__ ? "ryanabotreef" : ""),
  password:
    process.env.EXPO_PUBLIC_MULTI_VENDOR_RIDER_DEMO_PASSWORD ??
    (__DEV__ ? "Rider@123" : ""),
};

const singleVendorDemoCredentials: ILoginInitialValues = {
  username:
    process.env.EXPO_PUBLIC_SINGLE_VENDOR_RIDER_DEMO_USERNAME ??
    (__DEV__ ? "enategaRider@gmail.com" : ""),
  password:
    process.env.EXPO_PUBLIC_SINGLE_VENDOR_RIDER_DEMO_PASSWORD ??
    (__DEV__ ? "Enatega@123" : ""),
};

const LoginScreen = () => {
  // States
  const [passwordVisible, setPasswordVisible] = useState(false);

  // Hooks
  const { c } = useDastras();
  const client = useApolloClient();
  const { t } = useTranslation();
  const { onLogin, isLogging } = useLogin();
  const { isModeToggleEnabled, mode, selectMode } = useRiderMode();
  const loginInitialValues = useMemo(
    () =>
      mode === RIDER_SERVER_MODES.MULTI
        ? multiVendorDemoCredentials
        : singleVendorDemoCredentials,
    [mode],
  );

  // Handlers
  const onLoginHandler = async (creds: ILoginInitialValues) => {
    try {
      await onLogin(creds.username.toLowerCase(), creds.password);
    } catch (err: unknown) {
      if (__DEV__) {
        console.log(err);
      }
    }
  };

  // Clear any stale Apollo cache once when the login screen mounts (e.g. after
  // logout) — not on every `creds` change, which would abort in-flight queries.
  useEffect(() => {
    client
      ?.clearStore()
      .catch((err) => __DEV__ && console.log("Apollo clearStore error:", err));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onModeSelected = async (nextMode: RiderServerMode) => {
    if (isLogging) return;
    await selectMode(nextMode);
  };

  if (isLogging) {
    return (
      <View
        className="flex-1 items-center justify-center"
        style={{ backgroundColor: c.surface }}
      >
        <DText color="inkMuted">{t("Loading...")}</DText>
      </View>
    );
  }

  const fieldStyle = (hasError: boolean) => ({
    height: 52,
    borderRadius: radius.md,
    borderWidth: hasError ? 2 : 1,
    borderColor: hasError ? c.danger : c.line,
    backgroundColor: c.surfaceRaised,
    paddingHorizontal: 16,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 8,
  });

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ backgroundColor: c.navy }}
    >
      {/* Light icons over the navy header. */}
      <StatusBar style="light" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <Formik
          initialValues={loginInitialValues}
          enableReinitialize
          validationSchema={SignInSchema}
          onSubmit={onLoginHandler}
        >
          {({ handleChange, handleBlur, handleSubmit, values, errors }) => (
            <View className="flex-1">
              <Atlas
                kind="abr"
                ground="dark"
                height={180}
                seed={7}
                style={{ width: "100%" }}
              />
              <View
                style={{ backgroundColor: c.navy, paddingHorizontal: 24, paddingTop: 16, paddingBottom: 32 }}
              >
                <Wordmark size="lg" tone="saffron" tagline={t("Courier")} />
              </View>

              <View
                className="flex-1 overflow-hidden"
                style={{
                  backgroundColor: c.surface,
                  borderTopLeftRadius: radius.lg,
                  borderTopRightRadius: radius.lg,
                  paddingHorizontal: 24,
                  paddingTop: 28,
                  paddingBottom: 24,
                }}
              >
                <SheetRibbon />
                {isModeToggleEnabled && (
                  <ChipRow style={{ marginBottom: 16 }}>
                    {(
                      [
                        [RIDER_SERVER_MODES.MULTI, t("Multi Vendor")],
                        [RIDER_SERVER_MODES.SINGLE, t("Single Vendor")],
                      ] as const
                    ).map(([serverMode, label]) => (
                      <Chip
                        key={serverMode}
                        label={label}
                        selected={mode === serverMode}
                        onPress={() => void onModeSelected(serverMode)}
                      />
                    ))}
                  </ChipRow>
                )}

                <DText variant="h1" accessibilityRole="header">
                  {t("Enter Your Credentials to login")}
                </DText>
                <DText color="inkMuted" style={{ marginTop: 4, marginBottom: 20 }}>
                  {t("We'll check if you have an account")}
                </DText>

                <View style={fieldStyle(!!errors.username)}>
                  <Icon name="user" size={20} color={c.inkMuted} />
                  <TextInput
                    style={[type.body, { flex: 1, color: c.ink, paddingVertical: 0 }]}
                    placeholder={t("Email")}
                    placeholderTextColor={c.inkMuted}
                    keyboardType="email-address"
                    inputMode="email"
                    autoCapitalize="none"
                    value={values.username}
                    onChangeText={handleChange("username")}
                    onBlur={handleBlur("username")}
                  />
                </View>
                {errors.username && (
                  <DText variant="caption" color="danger" style={{ marginTop: 4 }}>
                    {errors.username}
                  </DText>
                )}

                <View style={[fieldStyle(!!errors.password), { marginTop: 12 }]}>
                  <TextInput
                    style={[type.body, { flex: 1, color: c.ink, paddingVertical: 0 }]}
                    placeholder={t("Password")}
                    secureTextEntry={!passwordVisible}
                    placeholderTextColor={c.inkMuted}
                    value={values.password}
                    onChangeText={handleChange("password")}
                    onBlur={handleBlur("password")}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("Password")}
                    hitSlop={12}
                    onPress={() => setPasswordVisible(!passwordVisible)}
                    style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
                  >
                    <DText variant="label" color="blue">
                      {passwordVisible ? t("Hide") : t("Show")}
                    </DText>
                  </Pressable>
                </View>
                {errors.password && (
                  <DText variant="caption" color="danger" style={{ marginTop: 4 }}>
                    {errors.password}
                  </DText>
                )}

                <Button
                  label={t("Login")}
                  variant="primary"
                  size="lg"
                  block
                  loading={isLogging}
                  disabled={isLogging}
                  onPress={() => handleSubmit()}
                  style={{ marginTop: 24 }}
                />
              </View>
            </View>
          )}
        </Formik>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default LoginScreen;
