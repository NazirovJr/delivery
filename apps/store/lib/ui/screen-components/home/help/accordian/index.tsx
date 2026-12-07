import { DText, Icon, useDastras } from "@/lib/ui/dastras";
import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

export default function HelpAccordian({
  heading,
  children,
  isLast,
}: {
  heading: string;
  children: ReactNode;
  isLast?: boolean;
}) {
  const { c, shadow } = useDastras();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <View
      style={[
        { backgroundColor: c.surfaceRaised, borderRadius: 16, overflow: "hidden", marginBottom: isLast ? 30 : 0 },
        shadow.card,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 12 }}
      >
        <DText variant="bodyStrong" style={{ flex: 1 }}>
          {t(heading)}
        </DText>
        <Icon name={open ? "minus" : "plus"} size={20} color={c.blue} />
      </Pressable>
      {open && <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>{children}</View>}
    </View>
  );
}
