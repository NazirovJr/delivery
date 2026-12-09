// Core
import {
  DrawerContentComponentProps,
  DrawerContentScrollView,
} from "@react-navigation/drawer";
import { useContext } from "react";
import { Alert, Linking, View } from "react-native";

// Context
import { AuthContext } from "@/lib/context/global/auth.context";

// Hooks
import { useOfficeChat } from "@/lib/hooks/useOfficeChat";

// Drawer
import CustomDrawerHeader from "@/lib/ui/screen-components/home/drawer/drawer-header";

// UI
import { DText, Icon, IconName, Press, radius, space, useDastras } from "@/lib/ui/dastras";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";

const ROUTE_ICONS: Record<string, IconName> = {
  orders: "home",
  language: "chat",
  "vehicle-type": "scooter",
  "work-schedule": "clock",
  cash: "cash",
  "bank-management": "card",
  "phone-setup": "sliders",
  help: "phone",
};

const websiteUrl = () =>
  process.env.EXPO_PUBLIC_WEBSITE_URL || process.env.EXPO_PUBLIC_API_URL || "";

function DrawerRow({
  icon,
  label,
  focused,
  badge,
  onPress,
}: {
  icon: IconName;
  label: string;
  focused?: boolean;
  badge?: number;
  onPress: () => void;
}) {
  const { c } = useDastras();
  return (
    <Press
      accessibilityRole="button"
      onPress={onPress}
      pressedStyle={{ opacity: 0.85 }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space[3],
        paddingHorizontal: space[4],
        paddingVertical: space[3],
        backgroundColor: focused ? c.blueSoft : "transparent",
        borderBottomWidth: 1,
        borderBottomColor: c.line,
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: radius.pill,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: focused ? c.blue : c.surfaceSunken,
        }}
      >
        <Icon name={icon} size={20} color={focused ? c.onBlue : c.ink} />
      </View>
      <DText
        variant="bodyStrong"
        color={focused ? "blue" : "ink"}
        style={{ flex: 1 }}
        numberOfLines={1}
      >
        {label}
      </DText>
      {badge ? (
        <View
          style={{
            minWidth: 22,
            height: 22,
            paddingHorizontal: 6,
            borderRadius: radius.pill,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.blue,
          }}
        >
          <DText variant="label" style={{ color: c.onBlue }}>
            {badge}
          </DText>
        </View>
      ) : null}
      <Icon name="chevron-right" size={18} color={focused ? c.blue : c.inkMuted} />
    </Press>
  );
}

export default function CustomDrawerContent(
  props: DrawerContentComponentProps
) {
  // Hooks
  const { c, scheme } = useDastras();
  const { t } = useTranslation();
  const { logout } = useContext(AuthContext);
  const { unread } = useOfficeChat({ live: false });

  const handleLogoutConfirmation = () => {
    Alert.alert(
      t("Logout"),
      t(
        "Are you sure you want to logout?",
        "Are you sure you want to logout?"
      ),
      [
        {
          text: t("Cancel", "Cancel"),
          style: "cancel",
        },
        {
          text: t("Logout"),
          style: "destructive",
          onPress: () => {
            if (logout) logout();
          },
        },
      ]
    );
  };

  return (
    <DrawerContentScrollView
      key={scheme.concat("Drawer_Content")}
      {...props}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{
        backgroundColor: c.surface,
        paddingBottom: 30,
        paddingStart: 0,
        paddingEnd: 0,
        paddingTop: 0,
      }}
    >
      <CustomDrawerHeader />
      {props.state.routes.map((route, index) => {
        const isFocused = props.state.index === index;
        const { options } = props.descriptors[route.key];
        if (route.name === "profile") {
          return (
            <DrawerRow
              key={route.key}
              icon="user"
              label={t("Profile")}
              onPress={() => router.replace("/(tabs)/profile")}
            />
          );
        }
        return (
          <DrawerRow
            key={route.key}
            icon={ROUTE_ICONS[route.name] ?? "document"}
            label={(options.drawerLabel as string) ?? route.name}
            focused={isFocused}
            badge={route.name === "help" ? unread : undefined}
            onPress={() => props.navigation.navigate(route.name)}
          />
        );
      })}

      {/* External links */}
      <DrawerRow
        icon="document"
        label={t("About Us")}
        onPress={() => Linking.openURL(`${websiteUrl()}/`)}
      />
      <DrawerRow
        icon="check"
        label={t("Privacy Policy")}
        onPress={() => Linking.openURL(`${websiteUrl()}/privacy`)}
      />
      <DrawerRow
        icon="parcel"
        label={t("Product Page")}
        onPress={() => Linking.openURL(`${websiteUrl()}/`)}
      />
      <DrawerRow icon="close" label={t("Logout")} onPress={handleLogoutConfirmation} />
    </DrawerContentScrollView>
  );
}
