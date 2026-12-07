import { fontFamily, useDastras } from "@/lib/ui/dastras";
import { useUserContext } from "@/lib/context/global/user.context";
import EarningBottomBar from "@/lib/ui/screen-components/earnings/view/bottom-bar";
import { Stack, usePathname } from "expo-router";
import { useTranslation } from "react-i18next";

export default function StackLayout() {
  // Hooks
  const { t } = useTranslation();
  const { c } = useDastras();
  const { modalVisible, setModalVisible } = useUserContext();
  const pathname = usePathname();
  return (
    <>
      <Stack
        screenOptions={{
          headerTitle: pathname.startsWith("/earnings/earnings-detail")
            ? t("Earnings Summary")
            : pathname.startsWith("/earnings/earnings-order-details")
              ? t("Deliveries")
              : t("Earnings"),
          headerBackTitle: t("Earnings"),
          headerTitleAlign: "center",
          headerTintColor: c.ink,
          headerTitleStyle: {
            color: c.ink,
            fontFamily: fontFamily.semibold,
            fontSize: 17,
          },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: c.surface },
          contentStyle: { backgroundColor: c.surface },
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            headerShown: true,
            headerTitle: t("Earnings"),
          }}
        />
        <Stack.Screen
          name="(routes)"
          options={{
            headerShown: true,
            headerTitle: t("Earnings Summary"),
            headerBackTitle: t("Earnings"),
          }}
        />
      </Stack>
      <EarningBottomBar
        totalDeliveries={modalVisible.totalDeliveries}
        modalVisible={modalVisible}
        setModalVisible={setModalVisible}
        totalEarnings={modalVisible?.totalEarningsSum ?? 0}
      />
    </>
  );
}
