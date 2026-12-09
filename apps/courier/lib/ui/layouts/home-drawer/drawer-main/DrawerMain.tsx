import { Drawer } from "expo-router/drawer";
import { DrawerActions } from "@react-navigation/native";
import { memo } from "react";
import { useTranslation } from "react-i18next";

import { useOfficeChat } from "@/lib/hooks/useOfficeChat";
import CustomDrawerContent from "@/lib/ui/screen-components/home/drawer/drawer-content";
import { IconButton, fontFamily, space, useDastras } from "@/lib/ui/dastras";

// Row icons come from drawer-content, so screens only carry label and title.
const SCREENS = [
  { name: "orders", label: "Home", title: "Orders" },
  { name: "language", label: "Language", title: "Language" },
  { name: "vehicle-type", label: "Vehicle Type", title: "Vehicle Type" },
  { name: "work-schedule", label: "Work Schedule", title: "Work Schedule" },
  { name: "bank-management", label: "Bank Management", title: "Bank Management" },
  { name: "help", label: "Help", title: "Help" },
];

const DrawerMain = () => {
  const { t } = useTranslation();
  const { c, scheme } = useDastras();
  const { unread } = useOfficeChat();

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
