// Core
import { StatusBar } from "expo-status-bar";
import { Formik } from "formik";
import { useMemo, useState } from "react";
// React Native
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
// Components
import {
  Atlas,
  Chip,
  DText,
  Wordmark,
  radius,
  type,
  useDastras,
} from "@/lib/ui/dastras";
// Schemas
import { SignInSchema } from "@/lib/utils/schema";
// Hook
import useLogin from "@/lib/hooks/useLogin";
// Interface
import { ILoginInitialValues } from "@/lib/utils/interfaces";
import { useTranslation } from "react-i18next";
import { CustomContinueButton } from "../../useable-components";
import { useStoreMode } from "@/lib/context/global/store-mode.context";
import { STORE_SERVER_MODES, StoreServerMode } from "@/lib/mode/store-mode";

const multiVendorDemoCredentials: ILoginInitialValues = {
  username:
    process.env.EXPO_PUBLIC_MULTI_VENDOR_STORE_DEMO_USERNAME ??
    (__DEV__ ? "FalafelTmeer@yopmail.com" : ""),
  password:
    process.env.EXPO_PUBLIC_MULTI_VENDOR_STORE_DEMO_PASSWORD ??
    (__DEV__ ? "Yalla0014yalla0014@" : ""),
};

const singleVendorDemoCredentials: ILoginInitialValues = {
  username:
    process.env.EXPO_PUBLIC_SINGLE_VENDOR_STORE_DEMO_USERNAME ??
    (__DEV__ ? "store@fastfresh.local" : ""),
  password:
    process.env.EXPO_PUBLIC_SINGLE_VENDOR_STORE_DEMO_PASSWORD ??
    (__DEV__ ? "Store@12345" : ""),
};

const LoginScreen = () => {
  // States
  const [passwordVisible, setPasswordVisible] = useState(false);

  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const { isLogging, onLogin } = useLogin();
  const { isModeToggleEnabled, isSwitchingMode, mode, selectMode } =
    useStoreMode();
  const loginInitialValues = useMemo(
    () =>
      mode === STORE_SERVER_MODES.MULTI
        ? multiVendorDemoCredentials
        : singleVendorDemoCredentials,
    [mode],
  );

  // Handlers
  const onLoginHandler = async (creds: ILoginInitialValues) => {
    await onLogin(creds.username, creds.password);
  };

  const onSelectMode = async (nextMode: StoreServerMode) => {
    if (isLogging || isSwitchingMode) return;
    await selectMode(nextMode);
  };

  const inputStyle = {
    flex: 1,
    height: 52,
    color: c.ink,
    ...type.body,
  };
  const fieldStyle = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    height: 52,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    backgroundColor: c.surfaceRaised,
    borderColor: c.line,
    alignSelf: "stretch" as const,
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.surface }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* Light icons over the navy header. */}
      <StatusBar style="light" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1 }}
      >
        <View style={{ height: 120 }}>
          <Atlas kind="abr" height={120} />
        </View>
        <View style={{ backgroundColor: c.navy, paddingHorizontal: 24, paddingVertical: 20 }}>
          <Wordmark size="md" tone="saffron" tagline={t("For restaurants")} />
        </View>
        <Formik
          initialValues={loginInitialValues}
          enableReinitialize={true}
          validationSchema={SignInSchema}
          onSubmit={onLoginHandler}
        >
          {({ handleChange, handleBlur, handleSubmit, values, errors }) => (
            <View
              style={{
                flex: 1,
                backgroundColor: c.surface,
                borderTopLeftRadius: radius.lg,
                borderTopRightRadius: radius.lg,
                marginTop: -16,
                padding: 24,
                gap: 12,
              }}
            >
              {isModeToggleEnabled && (
                <View style={{ flexDirection: "row", gap: 8, opacity: isLogging || isSwitchingMode ? 0.65 : 1 }}>
                  <Chip
                    label={t("Multi Vendor")}
                    selected={mode === STORE_SERVER_MODES.MULTI}
                    onPress={() => onSelectMode(STORE_SERVER_MODES.MULTI)}
                  />
                  <Chip
                    label={t("Single Vendor")}
                    selected={mode === STORE_SERVER_MODES.SINGLE}
                    onPress={() => onSelectMode(STORE_SERVER_MODES.SINGLE)}
                  />
                </View>
              )}

              <DText variant="h1" accessibilityRole="header">
                {t("Enter Your Credentials to login")}
              </DText>
              <DText color="inkMuted" style={{ marginBottom: 8 }}>
                {t("We'll check if you have an account")}
              </DText>

              <View style={fieldStyle}>
                <TextInput
                  style={inputStyle}
                  placeholder={t("Username or Email")}
                  placeholderTextColor={c.inkMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  accessibilityLabel={t("Username or Email")}
                  value={values.username}
                  onChangeText={handleChange("username")}
                  onBlur={handleBlur("username")}
                />
              </View>
              {errors.username && (
                <DText variant="caption" color="danger">
                  {errors?.username}
                </DText>
              )}

              <View style={fieldStyle}>
                <TextInput
                  style={inputStyle}
                  placeholder={t("Password")}
                  placeholderTextColor={c.inkMuted}
                  secureTextEntry={!passwordVisible}
                  accessibilityLabel={t("Password")}
                  value={values.password}
                  onChangeText={handleChange("password")}
                  onBlur={handleBlur("password")}
                />
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={() => setPasswordVisible(!passwordVisible)}
                  style={{ minHeight: 44, justifyContent: "center", paddingLeft: 8 }}
                >
                  <DText variant="bodyStrong" color="blue">
                    {passwordVisible ? t("Hide") : t("Show")}
                  </DText>
                </Pressable>
              </View>
              {errors.password && (
                <DText variant="caption" color="danger">
                  {errors?.password}
                </DText>
              )}

              <CustomContinueButton
                title={t("Login")}
                disabled={isLogging || isSwitchingMode}
                isLoading={isLogging}
                onPress={() => handleSubmit()}
              />
            </View>
          )}
        </Formik>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default LoginScreen;
