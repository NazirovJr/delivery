import { Card, DText, Icon, useDastras } from "@/lib/ui/dastras";
import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

export default function HelpAccordian({
  heading,
  children,
}: {
  heading: string;
  children: ReactNode;
}) {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Card padded={false}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        className="flex flex-row items-center justify-between w-full px-4 py-3 min-h-[56px] gap-3"
        onPress={() => setOpen(!open)}
      >
        <DText variant="h3" style={{ flex: 1 }}>
          {t(heading)}
        </DText>
        <Icon name={open ? "minus" : "plus"} size={20} color={c.blue} />
      </Pressable>

      {open && <View className="w-full px-4 pb-4">{children}</View>}
    </Card>
  );
}
