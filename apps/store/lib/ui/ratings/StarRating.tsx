import { View } from "react-native";

import { DText, Press, useDastras } from "@/lib/ui/dastras";

type StarRatingProps = {
  value: number;
  // Omit for a read-only row.
  onChange?: (stars: number) => void;
  size?: number;
};

export function StarRating({ value, onChange, size = 28 }: StarRatingProps) {
  const { c } = useDastras();
  return (
    <View style={{ flexDirection: "row", gap: 4 }} accessibilityLabel={`${value}/5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Press
          key={n}
          disabled={!onChange}
          hitSlop={6}
          accessibilityRole={onChange ? "button" : undefined}
          accessibilityLabel={`${n}`}
          onPress={() => onChange?.(n)}
        >
          <DText style={{ fontSize: size, lineHeight: size * 1.2, color: n <= value ? c.saffron : c.line }}>★</DText>
        </Press>
      ))}
    </View>
  );
}
