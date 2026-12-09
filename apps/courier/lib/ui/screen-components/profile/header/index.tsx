// Hooks
import { useUserContext } from "@/lib/context/global/user.context";
import { useTranslation } from "react-i18next";

// Core
import { View } from "react-native";
import { DText, radius, space, useDastras } from "@/lib/ui/dastras";

export default function ProfileHeader() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const { dataProfile } = useUserContext();
  const [first, second] = (dataProfile?.name ?? "").split(" ");
  const initials = (first?.[0] ?? "").concat(second?.[0] ?? "").toUpperCase();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space[3],
        padding: space[4],
        backgroundColor: c.surfaceRaised,
        borderBottomWidth: 1,
        borderBottomColor: c.line,
      }}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: radius.pill,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: c.saffron,
        }}
      >
        <DText variant="h3" color="onSaffron">
          {initials || "JS"}
        </DText>
      </View>
      <View style={{ flex: 1 }}>
        <DText variant="h3" numberOfLines={1}>
          {dataProfile?.name ?? t("rider name")}
        </DText>
        <DText variant="caption" color="inkMuted">
          {dataProfile?._id?.substring(0, 9).toUpperCase() ?? "rider id"}
        </DText>
      </View>
    </View>
  );
}
