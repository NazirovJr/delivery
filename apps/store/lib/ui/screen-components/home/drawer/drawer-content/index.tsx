// Core
import {
  DrawerContentComponentProps,
  DrawerContentScrollView,
} from "@react-navigation/drawer";
import { useContext } from "react";
import useStoreRole from "@/lib/hooks/useStoreRole";
import { canUse, type StoreFeature } from "@/lib/utils/methods/role-access";
import { Alert, Linking, TouchableOpacity, View } from "react-native";

// Context
import { AuthContext } from "@/lib/context/global/auth.context";

// Drawer
import CustomDrawerHeader from "@/lib/ui/screen-components/home/drawer/drawer-header";

// UI-Componetns
import { DText, useDastras } from "@/lib/ui/dastras";
import { useApptheme } from "@/lib/context/theme.context";
import {
  AboutIcon,
  LogoutIcon,
  PageIcon,
  PrivacyIcon,
  RightArrowIcon,
  UserIcon,
} from "@/lib/ui/useable-components/svg";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { ScrollView } from "react-native-gesture-handler";

const DRAWER_FEATURES: Record<string, StoreFeature> = {
  "work-schedule": "workSchedule",
  staff: "staff",
  "bank-management": "bankDetails",
};

export default function CustomDrawerContent(
  props: DrawerContentComponentProps,
) {
  // Hooks
  const { currentTheme } = useApptheme();
  const { c } = useDastras();
  const { t } = useTranslation();
  const { logout } = useContext(AuthContext);
  const role = useStoreRole();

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
      key={currentTheme?.concat("Drawer_Content")}
      {...props}
      // scrollEnabled={false}
      style={{ backgroundColor: c.surface }}
      contentContainerStyle={{
        backgroundColor: c.surface,
        paddingBottom: 20,
        paddingStart: 0,
        paddingEnd: 0,
        paddingTop: 0,
      }}
    >
      <CustomDrawerHeader />
      {/* Drawer Items with Right Arrow */}
      <ScrollView
        key={currentTheme?.concat("Drawer_Content").concat("Scroll_View")}
        style={{
          backgroundColor: c.surface,
          height: "auto",
          paddingBottom: 20,
        }}
        scrollEnabled={true}
      >
        {props.state.routes.map((route, index) => {
          const isFocused = props.state.index === index;
          const { options } = props.descriptors[route.key];
          const feature = DRAWER_FEATURES[route.name];
          if (feature && !canUse(role, feature)) return null;
          if (route.name === "profile") {
            return (
              <TouchableOpacity
                key={route.key}
                onPress={() => {
                  router.replace("/(protected)/(tabs)/profile");
                }}
                className={`flex-row justify-between items-center px-4 py-3 border-b-[0.5px] min-h-[56px]`}
                style={{ borderColor: c.line }}
              >
                <View className="flex-row items-center gap-3">
                  <View
                    className="h-[30px] w-[40px] rounded-full items-center justify-center"
                    style={{
                      backgroundColor: c.blueSoft,
                    }}
                  >
                    <UserIcon
                      width={16}
                      height={16}
                      color={c.blue}
                    />
                  </View>
                  <DText variant="bodyStrong">
                    {t("Profile")}
                  </DText>
                </View>
              </TouchableOpacity>
            );
          } else
            return (
              <TouchableOpacity
                key={route.key}
                onPress={() => props.navigation.navigate(route.name)}
                className={`flex-row justify-between items-center px-4 py-3 border-b-[0.5px]`}
                style={{
                  backgroundColor: isFocused ? c.blueSoft : c.surface,
                  borderColor: c.line,
                }}
              >
                {/* Left Icon and Label */}
                <View className="flex-row items-center gap-3">
                  <View
                    className="h-[40px] w-[40px] rounded-full items-center justify-center"
                    style={{
                      backgroundColor: isFocused ? c.blue : c.blueSoft,
                    }}
                  >
                    {options.drawerIcon
                      ? options.drawerIcon({
                          color: isFocused ? c.onBlue : c.blue,
                          size: 16,
                          focused: true,
                        })
                      : null}
                  </View>
                  <DText variant="bodyStrong" color={isFocused ? "blue" : "ink"}>
                    {(options.drawerLabel as string) ?? route.name}
                  </DText>
                </View>

                {/* Right Arrow Icon */}
                <RightArrowIcon
                  color={isFocused ? c.blue : c.inkMuted}
                  height={20}
                  width={20}
                />
              </TouchableOpacity>
            );
        })}

        {/* EXTERNAL LINKS  */}
        <TouchableOpacity
          onPress={() => {
            Linking.openURL(`${(process.env.EXPO_PUBLIC_WEBSITE_URL || process.env.EXPO_PUBLIC_API_URL || "")}/`);
          }}
          className="flex-row justify-between items-center px-4 py-3 border-b-[0.5px] min-h-[56px]"
          style={{ borderColor: c.line }}
        >
          <View className="flex-row items-center gap-3">
            <View
              className="h-[30px] w-[40px] rounded-full items-center justify-center"
              style={{ backgroundColor: c.blueSoft }}
            >
              <AboutIcon width={16} height={16} color={c.blue} />
            </View>
            <DText variant="bodyStrong">
              {t("About Us")}
            </DText>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            Linking.openURL(`${(process.env.EXPO_PUBLIC_WEBSITE_URL || process.env.EXPO_PUBLIC_API_URL || "")}/privacy`);
          }}
          className="flex-row justify-between items-center px-4 py-3 border-b-[0.5px] min-h-[56px]"
          style={{ borderColor: c.line }}
        >
          <View className="flex-row items-center gap-3">
            <View
              className="h-[30px] w-[40px] rounded-full items-center justify-center"
              style={{ backgroundColor: c.blueSoft }}
            >
              <PrivacyIcon width={16} height={16} color={c.blue} />
            </View>
            <DText variant="bodyStrong">
              {t("Privacy Policy")}
            </DText>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            Linking.openURL(`${(process.env.EXPO_PUBLIC_WEBSITE_URL || process.env.EXPO_PUBLIC_API_URL || "")}/`);
          }}
          className="flex-row justify-between items-center px-4 py-3 border-b-[0.5px] min-h-[56px]"
          style={{ borderColor: c.line }}
        >
          <View className="flex-row items-center gap-3">
            <View
              className="h-[30px] w-[40px] rounded-full items-center justify-center"
              style={{ backgroundColor: c.blueSoft }}
            >
              <PageIcon width={16} height={16} color={c.blue} />
            </View>
            <DText variant="bodyStrong">
              {t("Product Page")}
            </DText>
          </View>
        </TouchableOpacity>
        {/* Logout Button */}

        <TouchableOpacity
          onPress={handleLogoutConfirmation}
          className="flex-row justify-between items-center px-4 py-3 border-b-[0.5px] min-h-[56px]"
          style={{ borderColor: c.line }}
        >
          <View className="flex-row items-center gap-3">
            <View
              className="h-[30px] w-[40px] rounded-full items-center justify-center"
              style={{ backgroundColor: c.blueSoft }}
            >
              <LogoutIcon width={16} height={16} color={c.blue} />
            </View>
            <DText variant="bodyStrong">
              {t("Logout")}
            </DText>
          </View>
        </TouchableOpacity>
      </ScrollView>
    </DrawerContentScrollView>
  );
}
