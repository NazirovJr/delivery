// Kit
import { Button } from "@/lib/ui/dastras";

// Hooks
import { useTranslation } from "react-i18next";

export default function UpdateScheduleBtn({
  onHandlerSubmit,
  isUpatingSchedule,
}: {
  onHandlerSubmit: () => Promise<void>;
  isUpatingSchedule: boolean;
  width: number;
}) {
  // Hooks
  const { t } = useTranslation();

  return (
    <Button
      label={t("Update Schedule")}
      variant="primary"
      size="lg"
      block
      loading={isUpatingSchedule}
      onPress={onHandlerSubmit}
    />
  );
}
