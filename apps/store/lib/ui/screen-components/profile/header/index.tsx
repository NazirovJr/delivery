import { useUserContext } from "@/lib/context/global/user.context";
import { useTranslation } from "react-i18next";
import { Image, View } from "react-native";
import { Card, DText, useDastras } from "@/lib/ui/dastras";

const initials = (name?: string | null) => {
  if (!name || typeof name !== "string") return "JS";
  const [a, b] = name.split(" ");
  return `${a?.[0] ?? ""}${b?.[0] ?? ""}`.toUpperCase() || "JS";
};

export default function ProfileHeader() {
  const { c } = useDastras();
  const { t } = useTranslation();
  const { dataProfile } = useUserContext();

  return (
    <View style={{ padding: 16 }}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            overflow: "hidden",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.blueSoft,
          }}
        >
          {dataProfile?.logo ? (
            <Image source={{ uri: dataProfile.logo }} style={{ width: 64, height: 64 }} resizeMode="cover" />
          ) : (
            <DText variant="h2" color="blue">
              {initials(dataProfile?.name)}
            </DText>
          )}
        </View>
        <DText variant="h2" numberOfLines={2} style={{ flex: 1 }}>
          {dataProfile?.name ?? t("store name")}
        </DText>
      </Card>
    </View>
  );
}
