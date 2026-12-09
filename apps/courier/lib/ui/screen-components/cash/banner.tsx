import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import { useRiderCash } from "@/lib/hooks/useRiderCash";
import { DText, Icon, Press, radius, space, useDastras } from "@/lib/ui/dastras";
import { cashLimitState } from "@/lib/utils/cash";

// Shown above the order list once the cash limit is reached; the server refuses new orders anyway.
export default function CashLimitBanner() {
  const { c } = useDastras();
  const { t } = useTranslation();
  const router = useRouter();
  const { cash } = useRiderCash();

  if (!cash || cashLimitState(cash.cashHeld, cash.cashLimit) !== "blocked") return null;

  return (
    <Press
      accessibilityRole="button"
      onPress={() => router.navigate("/(tabs)/home/cash")}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space[3],
        marginHorizontal: space[4],
        marginBottom: space[3],
        padding: space[3],
        borderRadius: radius.md,
        backgroundColor: c.dangerSoft,
      }}
    >
      <Icon name="cash" size={22} color={c.danger} />
      <DText variant="bodyStrong" color="danger" style={{ flex: 1 }}>
        {t("Hand in cash to the office to take new orders")}
      </DText>
      <Icon name="chevron-right" size={18} color={c.danger} />
    </Press>
  );
}
