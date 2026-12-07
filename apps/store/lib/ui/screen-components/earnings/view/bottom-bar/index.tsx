// Contexts
import { useUserContext } from "@/lib/context/global/user.context";

// Interfaces
import { IEarningBottomProps } from "@/lib/utils/interfaces/earning.interface";

// Expo
import { router } from "expo-router";
import { useTranslation } from "react-i18next";

// Core
import { View } from "react-native";

// React Native Modal
import ReactNativeModal from "react-native-modal";

// Kit
import {
  DText,
  Icon,
  IconButton,
  Press,
  SheetRibbon,
  formatPrice,
  radius,
  useDastras,
} from "@/lib/ui/dastras";

export default function EarningBottomBar({
  totalEarnings,
  totalDeliveries,
  modalVisible,
  setModalVisible,
}: IEarningBottomProps) {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();

  // Contexts
  const { setStoreOrderEarnings } = useUserContext();

  // Handlers
  function closeModal() {
    setModalVisible({
      bool: false,
      _id: "",
      date: "",
      earningsArray: [],
      totalEarningsSum: 0,
      totalDeliveries: 0,
      totalOrderAmount: 0,
    });
  }

  return (
    <ReactNativeModal
      animationIn={"slideInUp"}
      animationOut={"slideOutDown"}
      isVisible={modalVisible.bool}
      onBackdropPress={closeModal}
      useNativeDriver
      style={{ margin: 0, justifyContent: "flex-end" }}
    >
      <View
        style={{
          width: "100%",
          backgroundColor: c.surfaceRaised,
          borderTopLeftRadius: radius.lg,
          borderTopRightRadius: radius.lg,
          overflow: "hidden",
          padding: 20,
          paddingTop: 24,
          paddingBottom: 32,
          gap: 8,
        }}
      >
        <SheetRibbon />
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <DText variant="h2">{t("Earnings")}</DText>
          <IconButton
            icon="close"
            label={t("Close")}
            variant="ghost"
            size="sm"
            onPress={closeModal}
          />
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingVertical: 12,
          }}
        >
          <DText variant="bodyStrong">{t("Total Earnings")}</DText>
          <DText variant="price">{formatPrice(totalEarnings)}</DText>
        </View>
        <Press
          accessibilityRole="button"
          pressedStyle={{ opacity: 0.7 }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingVertical: 12,
          }}
          onPress={() => {
            router.push({
              pathname:
                "/(protected)/(tabs)/earnings/(routes)/earnings-order-details",
            });
            setStoreOrderEarnings(modalVisible.earningsArray);
            closeModal();
          }}
        >
          <DText variant="bodyStrong">
            {t("Deliveries")} ({totalDeliveries})
          </DText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <DText variant="price">{formatPrice(totalEarnings)}</DText>
            <Icon name="chevron-right" size={20} color={c.inkMuted} />
          </View>
        </Press>
      </View>
    </ReactNativeModal>
  );
}
