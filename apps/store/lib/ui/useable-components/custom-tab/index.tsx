import { Pressable, View } from "react-native";

import { DText, useDastras } from "@/lib/ui/dastras";
import { ICustomTabProps } from "@/lib/utils/interfaces";
import { useTranslation } from "react-i18next";

const CustomTab = ({
  options,
  selectedTab,
  setSelectedTab,
  deliveryCount,
  pickupCount,
}: ICustomTabProps) => {
  const { c } = useDastras();
  const { t } = useTranslation();

  return (
    <View
      className="sticky top-0 z-10 w-full"
      style={{ backgroundColor: c.surface, paddingHorizontal: 16, paddingVertical: 12 }}
    >
      <View style={{ flexDirection: "row", gap: 8 }}>
        {options.map((option) => {
          const count =
            option === "Delivery Orders"
              ? deliveryCount
              : option === "Pick up Orders"
                ? pickupCount
                : 0;
          const selected = selectedTab === option;
          const fg = selected ? c.surface : c.ink;

          return (
            <Pressable
              key={String(option)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setSelectedTab(option)}
              style={{
                flex: 1,
                minHeight: 44,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                paddingHorizontal: 12,
                borderRadius: 999,
                borderWidth: 1,
                backgroundColor: selected ? c.ink : c.surfaceRaised,
                borderColor: selected ? c.ink : c.line,
              }}
            >
              <DText
                variant="bodyStrong"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={{ color: fg, fontSize: 14, flexShrink: 1 }}
              >
                {t(option)}
              </DText>
              {count > 0 && (
                <View
                  style={{
                    backgroundColor: c.blue,
                    borderRadius: 999,
                    minWidth: 20,
                    height: 20,
                    paddingHorizontal: 5,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <DText variant="label" style={{ color: c.onBlue, fontSize: 11, lineHeight: 14 }}>
                    {count}
                  </DText>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

export default CustomTab;
