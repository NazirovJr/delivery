// Moti
import { MotiView, Text } from "moti";

// Hooks
import { useDastras } from "@/lib/ui/dastras";
import { useTranslation } from "react-i18next";

export default function WalletHeadingSkeleton() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  return (
    <MotiView
      className="p-3"
      style={{ backgroundColor: c.surface }}
    >
      <Text
        className="font-bold text-lg pb-5 mt-0"
        style={{
          backgroundColor: c.surface,
          color: c.ink,
        }}
      >
        {t("Recent Transactions")}
      </Text>
    </MotiView>
  );
}
