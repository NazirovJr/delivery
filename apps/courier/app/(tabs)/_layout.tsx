import { AuthContext } from "@/lib/context/global/auth.context";
import SpinnerComponent from "@/lib/ui/useable-components/spinner";
import { Redirect, Tabs, usePathname } from "expo-router";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BottomTabBarProps } from "@react-navigation/bottom-tabs";

// Dastras kit
import { BottomNav, IconName } from "@/lib/ui/dastras";

// Hooks
import { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

const TAB_ICONS: Record<string, IconName> = {
  home: "home",
  wallet: "card",
  earnings: "cash",
  profile: "user",
};

const TabBar = ({ state, descriptors, navigation }: BottomTabBarProps) => {
  const { bottom } = useSafeAreaInsets();
  const routes = state.routes.filter(
    (r) => (descriptors[r.key].options as { href?: unknown }).href !== null,
  );
  const active = routes.findIndex((r) => r.key === state.routes[state.index].key);

  const onChange = (i: number) => {
    const route = routes[i];
    const focused = route.key === state.routes[state.index].key;
    const event = navigation.emit({
      type: "tabPress",
      target: route.key,
      canPreventDefault: true,
    });
    if (!focused && !event.defaultPrevented) {
      if (process?.env?.EXPO_OS === "ios") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      navigation.navigate(route.name, route.params);
    }
  };

  return (
    <BottomNav
      active={active}
      onChange={onChange}
      bottomInset={bottom}
      items={routes.map((r) => ({
        icon: TAB_ICONS[r.name] ?? "home",
        label: String(descriptors[r.key].options.title ?? r.name),
      }))}
    />
  );
};

const RootLayout = () => {
  // States
  const [tabKey, setTabKey] = useState(1);

  // Hooks
  const pathName = usePathname();
  const { t } = useTranslation();
  const { token, isAuthReady } = useContext(AuthContext);

  useEffect(() => {
    if (pathName.startsWith("/wallet/success")) {
      setTabKey((prev) => prev + 1); // Force a re-render of the tab bar
    }
  }, [pathName]);

  if (!isAuthReady) {
    return <SpinnerComponent />;
  }

  if (!token) {
    return <Redirect href="/login" />;
  }

  return (
    <Tabs
      key={tabKey}
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen
        name="home"
        options={{ href: "/(tabs)/home/orders", title: t("Home") }}
      />
      <Tabs.Screen name="wallet" options={{ title: t("Wallet") }} />
      <Tabs.Screen name="earnings" options={{ title: t("Earnings") }} />
      <Tabs.Screen
        name="profile"
        options={{ title: t("Profile"), headerShown: false }}
      />
    </Tabs>
  );
};

export default RootLayout;
