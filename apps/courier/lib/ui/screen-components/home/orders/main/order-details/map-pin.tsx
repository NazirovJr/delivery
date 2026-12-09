import { View } from "react-native";

import { Icon, IconName, useDastras } from "@/lib/ui/dastras";

// 44px map pin: restaurant on raised, courier on saffron, customer on blue.
export const MapPin = ({ icon, tone }: { icon: IconName; tone: "raised" | "saffron" | "blue" }) => {
  const { c, shadow } = useDastras();
  const bg = { raised: c.surfaceRaised, saffron: c.saffron, blue: c.blue }[tone];
  const fg = { raised: c.ink, saffron: c.onSaffron, blue: c.onBlue }[tone];
  return (
    <View
      style={[
        {
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: bg,
          borderWidth: 2,
          borderColor: c.surfaceRaised,
        },
        shadow.card,
      ]}
    >
      <Icon name={icon} size={22} color={fg} />
    </View>
  );
};
