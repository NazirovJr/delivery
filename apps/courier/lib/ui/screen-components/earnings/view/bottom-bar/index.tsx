// Contexts
import { useUserContext } from "@/lib/context/global/user.context";

// Interfaces
import { IEarningBottomProps } from "@/lib/utils/interfaces/earning.interface";

// Expo
import { router } from "expo-router";
import { useTranslation } from "react-i18next";

// Core
import { View } from "react-native";

// Components
import BottomSheetModal from "@/lib/ui/useable-components/bottom-sheet-modal";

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
  totalTips,
  modalVisible,
  setModalVisible,
}: IEarningBottomProps) {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();

  // Contexts
  const { setRiderOrderEarnings } = useUserContext();

  // Handlers
  function closeModal() {
    setModalVisible({
      bool: false,
      _id: "",
      date: "",
      earningsArray: [],
      totalEarningsSum: 0,
      totalTipsSum: 0,
      totalDeliveries: 0,
    });
  }

  return (
    <BottomSheetModal isVisible={modalVisible.bool} onClose={closeModal}>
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
        <Row label={t("Total Earnings")} value={formatPrice(totalEarnings)} />
        <Row label={t("Tips")} value={formatPrice(totalTips)} />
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
              pathname: "/(tabs)/earnings/(routes)/earnings-order-details",
            });
            setRiderOrderEarnings(modalVisible.earningsArray);
            closeModal();
          }}
        >
          <DText variant="bodyStrong" color="blue">
            {t("Deliveries")} ({totalDeliveries})
          </DText>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <DText variant="price" color="blue">
              {formatPrice(totalEarnings - totalTips)}
            </DText>
            <Icon name="chevron-right" size={20} color={c.blue} />
          </View>
        </Press>
      </View>
    </BottomSheetModal>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingVertical: 12,
      }}
    >
      <DText variant="bodyStrong">{label}</DText>
      <DText variant="price">{value}</DText>
    </View>
  );
}
