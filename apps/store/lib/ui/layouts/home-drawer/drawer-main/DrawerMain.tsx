import { Icon, useDastras } from "@/lib/ui/dastras";
import CustomDrawerContent from "@/lib/ui/screen-components/home/drawer/drawer-content";
import {
  CardIcon,
  HelpIcon,
  HomeIcon,
  LanguageIcon,
} from "@/lib/ui/useable-components/svg";
import { Ionicons } from "@expo/vector-icons";
import { DrawerActions } from "@react-navigation/native";
import { Drawer } from "expo-router/drawer";
import { useTranslation } from "react-i18next";
import { TouchableOpacity } from "react-native";

export default function DrawerMain() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  return (
    <Drawer
      drawerContent={CustomDrawerContent}
      initialRouteName="orders"
      screenOptions={({ navigation }) => ({
        swipeEnabled: false,
        lazy: true,
        headerTintColor: c.ink,
        headerTitleStyle: { fontFamily: "Onest-Bold", fontSize: 17, color: c.ink },
        headerLeft: () => {
          return (
            <TouchableOpacity
              onPress={() => {
                navigation.dispatch(DrawerActions.toggleDrawer());
              }}
              accessibilityRole="button"
              accessibilityLabel={t("Menu")}
              style={{ marginLeft: 8, width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
            >
              <Ionicons name="menu" size={24} color={c.ink} />
            </TouchableOpacity>
          );
        },
        drawerHideStatusBarOnOpen: true,
        drawerActiveBackgroundColor: c.blueSoft,
        drawerActiveTintColor: c.blue,
        headerShadowVisible: false,
        headerTitleAlign: "center",
        headerStyle: {
          backgroundColor: c.surface,
        },
        drawerStatusBarAnimation: "slide",
        drawerItemStyle: {
          borderRadius: 0,
          marginTop: 4,
        },
        drawerStyle: {
          marginBottom: 45,
        },
      })}
    >
      <Drawer.Screen
        name="orders"
        options={{
          drawerLabel: t("Home"),
          title: t("Orders"),
          drawerIcon: ({ color, size }) => (
            <HomeIcon color={color} height={size} width={size} />
          ),
        }}
      />
      <Drawer.Screen
        name="work-schedule"
        options={{
          drawerLabel: t("Work Schedule"),
          title: t("Work Schedule"),
          drawerIcon: ({ color, size }) => (
            <Icon name="clock" color={color} size={size} />
          ),
        }}
      />
      <Drawer.Screen
        name="menu"
        options={{
          drawerLabel: t("Menu"),
          title: t("Menu"),
          drawerIcon: ({ color, size }) => (
            <Ionicons name="restaurant-outline" color={color} size={size} />
          ),
        }}
      />
      <Drawer.Screen
        name="staff"
        options={{
          drawerLabel: t("Staff"),
          title: t("Staff"),
          drawerIcon: ({ color, size }) => (
            <Ionicons name="people-outline" color={color} size={size} />
          ),
        }}
      />
      <Drawer.Screen
        name="reviews"
        options={{
          drawerLabel: t("Reviews"),
          title: t("Reviews"),
          drawerIcon: ({ color, size }) => <Icon name="star" color={color} size={size} />,
        }}
      />
      <Drawer.Screen
        name="language"
        options={{
          drawerLabel: t("Language"),
          title: t("Language"),
          drawerIcon: ({ color, size }) => (
            <LanguageIcon color={color} height={size} width={size} />
          ),
        }}
      />
      <Drawer.Screen
        name="bank-management"
        options={{
          drawerLabel: t("Bank Management"),
          title: t("Bank Management"),
          drawerIcon: ({ color, size }) => (
            <CardIcon color={color} height={size} width={size} />
          ),
        }}
      />
      <Drawer.Screen
        name="help"
        options={{
          drawerLabel: t("Help"),
          title: t("Help"),
          drawerIcon: ({ color, size }) => (
            <HelpIcon color={color} height={size} width={size} />
          ),
        }}
      />
    </Drawer>
  );
}
