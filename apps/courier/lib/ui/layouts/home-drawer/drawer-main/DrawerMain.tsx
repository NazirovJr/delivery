import { Drawer } from "expo-router/drawer";
import { DrawerActions } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { logger } from "@dastras/core";
import { useRouter } from "expo-router";
import { memo, useEffect } from "react";
import { useTranslation } from "react-i18next";

import { useOfficeChat } from "@/lib/hooks/useOfficeChat";
import CustomDrawerContent from "@/lib/ui/screen-components/home/drawer/drawer-content";
import { SETUP_SEEN_KEY } from "@/lib/utils/phone-setup";
import { IconButton, fontFamily, space, useDastras } from "@/lib/ui/dastras";

// Row icons come from drawer-content, so screens only carry label and title.
const SCREENS = [
  { name: "orders", label: "Home", title: "Orders" },
  { name: "language", label: "Language", title: "Language" },
  { name: "vehicle-type", label: "Vehicle Type", title: "Vehicle Type" },
  { name: "work-schedule", label: "Work Schedule", title: "Work Schedule" },
  { name: "cash", label: "Cash on hand", title: "Cash on hand" },
  { name: "bank-management", label: "Bank Management", title: "Bank Management" },
  { name: "phone-setup", label: "Phone setup", title: "Phone setup" },
  { name: "help", label: "Help", title: "Help" },
];

const DrawerMain = () => {
  const { t } = useTranslation();
  const { c, scheme } = useDastras();
  const { unread } = useOfficeChat();
  const router = useRouter();

  // The drawer only mounts after login: show the phone setup once per device
  useEffect(() => {
    (async () => {
      try {
        if (await AsyncStorage.getItem(SETUP_SEEN_KEY)) return;
        await AsyncStorage.setItem(SETUP_SEEN_KEY, "1");
        router.navigate("/(tabs)/home/phone-setup");
      } catch (e) {
        logger.error("Phone setup flag failed", e);
      }
    })();
  }, [router]);

  return (
    <Drawer
      key={scheme}
      drawerContent={CustomDrawerContent}
      initialRouteName="orders"
      screenOptions={({ navigation }) => ({
        swipeEnabled: false,
        lazy: true,
        headerStyle: { backgroundColor: c.surface },
        headerTitleStyle: { color: c.ink, fontFamily: fontFamily.semibold, fontSize: 17 },
        headerTintColor: c.ink,
        headerLeft: () => (
          <IconButton
            icon="menu"
            label={t("Menu")}
            variant="ghost"
            badge={unread || undefined}
            style={{ marginLeft: space[2] }}
            onPress={() => navigation.dispatch(DrawerActions.toggleDrawer())}
          />
        ),
        drawerHideStatusBarOnOpen: true,
        headerShadowVisible: false,
        headerTitleAlign: "center",
        drawerStatusBarAnimation: "slide",
        drawerStyle: { backgroundColor: c.surface },
      })}
    >
      {SCREENS.map((s) => (
        <Drawer.Screen key={s.name} name={s.name} options={{ drawerLabel: t(s.label), title: t(s.title) }} />
      ))}
    </Drawer>
  );
};

export default memo(DrawerMain);
