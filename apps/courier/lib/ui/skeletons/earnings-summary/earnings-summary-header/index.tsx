// Moti
import { MotiView } from "moti";
import { Skeleton } from "moti/skeleton";

// Hooks
import { DText, useDastras } from "@/lib/ui/dastras";
import { useTranslation } from "react-i18next";

export default function EarningSummaryHeader() {
  // Hooks
  const { c, scheme } = useDastras();
  const { t } = useTranslation();
  return (
    <MotiView
      className="flex flex-col gap-3 p-3 w-full "
      style={{ backgroundColor: c.surface }}
    >
      <DText variant="h3" style={{ paddingBottom: 20 }}>{t("Summary")}</DText>
      <MotiView className="flex flex-row justify-between w-[95%]">
        <MotiView className="flex flex-col gap-2 items-center">
          <DText variant="caption" color="inkMuted">
            {t("Total Earnings")}
          </DText>
          <Skeleton
            colorMode={scheme}
            width={100}
            height={70}
          />
        </MotiView>
        <MotiView className="flex flex-col gap-2 items-center">
          <DText variant="caption" color="inkMuted">
            {t("Total Tips")}
          </DText>
          <Skeleton
            colorMode={scheme}
            width={100}
            height={70}
          />
        </MotiView>
        <MotiView className="flex flex-col gap-2 items-center">
          <DText variant="caption" color="inkMuted">
            {t("Total Deliveries")}
          </DText>
          <Skeleton
            colorMode={scheme}
            width={100}
            height={70}
          />
        </MotiView>
      </MotiView>
    </MotiView>
  );
}
