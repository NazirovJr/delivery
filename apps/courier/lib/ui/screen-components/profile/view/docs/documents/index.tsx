// Hooks
import { useUserContext } from "@/lib/context/global/user.context";
import { useTranslation } from "react-i18next";

// Types & Interfaces
import { TRiderProfileBottomBarBit } from "@/lib/utils/types/rider";
import { Dispatch, SetStateAction } from "react";

// Core
import { Pressable, View } from "react-native";
import { Card, DText, StatusPill } from "@/lib/ui/dastras";

export default function DocumentsSection({
  setIsFormOpened,
}: {
  setIsFormOpened: Dispatch<SetStateAction<TRiderProfileBottomBarBit>>;
}) {
  // Hooks
  const { t } = useTranslation();
  const { dataProfile } = useUserContext();

  const rows = [
    {
      title: t("Driving License"),
      submitted: !!dataProfile?.licenseDetails,
      form: "LICENSE_FORM" as const,
    },
    {
      title: t("Vehicle Plate"),
      submitted: !!dataProfile?.vehicleDetails,
      form: "VEHICLE_FORM" as const,
    },
  ];

  return (
    <View className="flex flex-col w-full px-4 gap-3">
      {rows.map((row) => (
        <Card key={row.form} style={{ gap: 12 }}>
          <View className="flex flex-row w-full justify-between items-center">
            <DText variant="h3">{row.title}</DText>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => setIsFormOpened(row.form)}
              style={{ minHeight: 44, justifyContent: "center" }}
            >
              <DText variant="bodyStrong" color="blue">
                {row.submitted ? t("Update") : t("Add")}
              </DText>
            </Pressable>
          </View>
          <View className="flex flex-row">
            <StatusPill
              tone={row.submitted ? "blue" : "danger"}
              label={row.submitted ? t("Submitted Data") : t("Missing Data")}
            />
          </View>
        </Card>
      ))}
    </View>
  );
}
