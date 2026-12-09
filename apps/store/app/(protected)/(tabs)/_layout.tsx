import useStoreRole from "@/lib/hooks/useStoreRole";
import { BottomNav, IconName, useDastras } from "@/lib/ui/dastras";
import { canUse, type StoreFeature } from "@/lib/utils/methods/role-access";
import { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Tabs, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

const TAB_ICONS: Record<string, IconName> = {
  home: "bowl",
  wallet: "cash",
  earnings: "document",
  profile: "user",
};

const TAB_FEATURES: Record<string, StoreFeature> = { wallet: "wallet", earnings: "earnings" };

const DastrasTabBar = ({
  state,
  descriptors,
  navigation,
  hidden,
}: BottomTabBarProps & { hidden: boolean }) => {
  const insets = useSafeAreaInsets();
  const role = useStoreRole();
  if (hidden) return <View />;
  const routes = state.routes.filter(
    (r) => TAB_ICONS[r.name] && (!TAB_FEATURES[r.name] || canUse(role, TAB_FEATURES[r.name])),
  );
  const active = routes.findIndex((r) => r.key === state.routes[state.index]?.key);
  return (
    <BottomNav
      active={active}
      bottomInset={insets.bottom}
      items={routes.map((r) => ({
        label: String(descriptors[r.key].options.title ?? r.name),
        icon: TAB_ICONS[r.name],
      }))}
      onChange={(i) => navigation.navigate(routes[i].name as never)}
    />
  );
};

const RootLayout = () => {
  const [tabKey, setTabKey] = useState(0);
  const pathName = usePathname();
  const { t } = useTranslation();
  const { c } = useDastras();
  const hideBar = pathName.startsWith("/wallet/success");

  useEffect(() => {
    setTabKey((prev) => prev + 1);
  }, [pathName]);

  return (
    <Tabs
      key={tabKey}
      tabBar={(props) => <DastrasTabBar {...props} hidden={hideBar} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen
        name="home"
        options={{
          href: "/(protected)/(tabs)/home/orders",
          title: t("Home"),
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: t("Wallet"),
        }}
      />
      <Tabs.Screen
        name="earnings"
        options={{
          title: t("Earnings"),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          headerShown: true,
          headerTitle: t("Profile"),
          headerTitleAlign: "center",
          headerStyle: { backgroundColor: c.surface },
          headerTitleStyle: { color: c.ink, fontFamily: "Onest-Bold" },
          title: t("Profile"),
        }}
      />
    </Tabs>
  );
};

export default RootLayout;
