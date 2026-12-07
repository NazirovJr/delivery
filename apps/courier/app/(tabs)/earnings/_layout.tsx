// Hooks
import { useUserContext } from "@/lib/context/global/user.context";
import { Stack, usePathname } from "expo-router";

// Components
import { fontFamily, useDastras } from "@/lib/ui/dastras";
import EarningBottomBar from "@/lib/ui/screen-components/earnings/view/bottom-bar";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

export default function StackLayout() {
  // Hooks
  const { modalVisible, setModalVisible } = useUserContext();
  const pathname = usePathname();
  const { t } = useTranslation();
  const { c } = useDastras();

  return (
    <>
      {/* The native header already pads for the status bar. */}
      <View style={{ flex: 1, backgroundColor: c.surface }}>
        <Stack
          screenOptions={{
            headerTitle:
              pathname.startsWith("/earnings/earnings-detail") ?
                t("Earnings Summary")
              : pathname.startsWith("/earnings/earnings-order-details") ?
                t("Deliveries")
              : t("Earnings"),

            headerTitleAlign: "center",
            headerShadowVisible: false,
            headerTintColor: c.ink,
            headerTitleStyle: { color: c.ink, fontFamily: fontFamily.semibold },
            headerStyle: { backgroundColor: c.surface },
            contentStyle: { backgroundColor: c.surface },
          }}
        >
          <Stack.Screen
            name="index"
            options={{ headerShown: true, headerTitle: t("Earnings") }}
          />
          <Stack.Screen
            name="(routes)"
            options={{
              headerShown: true,
              headerTitle: t("Earnings Order Details"),
              headerBackTitle: t("Earnings"),
            }}
          />
        </Stack>
        <EarningBottomBar
          modalVisible={modalVisible}
          setModalVisible={setModalVisible}
          totalDeliveries={modalVisible.earningsArray.length || 0}
          totalEarnings={modalVisible.totalEarningsSum}
          totalTips={modalVisible.totalTipsSum}
        />
      </View>
    </>
  );
}
