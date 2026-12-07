import type { PropsWithChildren, JSX } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { DText, Icon, Press, space, useDastras } from "@/lib/ui/dastras";

type AccordionItemPros = PropsWithChildren<{
  title: string;
}>;

export default function AccordionItem({
  children,
  title,
}: AccordionItemPros): JSX.Element {
  const { t } = useTranslation();
  const { c } = useDastras();
  const [expanded, setExpanded] = useState(false);

  return (
    <View>
      <Press
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingVertical: space[2],
        }}
      >
        <DText variant="bodyStrong" style={{ flex: 1 }}>
          {t(title)}
        </DText>
        <View style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}>
          <Icon name="chevron-down" size={22} color={c.blue} />
        </View>
      </Press>
      {expanded && children}
    </View>
  );
}
