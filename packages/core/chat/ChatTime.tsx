import { StyleProp, StyleSheet, Text, TextStyle, View } from "react-native";
import { fmtTime } from "../format";

type Props = {
  currentMessage?: { createdAt?: unknown } | null;
  position?: "left" | "right";
  timeTextStyle?: { left?: StyleProp<TextStyle>; right?: StyleProp<TextStyle> };
};

// Message time for GiftedChat's `renderTime`. Its own `Time` formats in the device zone; this uses the business zone.
export function ChatTime({ currentMessage, position = "left", timeTextStyle }: Props) {
  const label = fmtTime(currentMessage?.createdAt);
  if (!label) return null;
  return (
    <View style={styles.box}>
      <Text style={[styles.text, timeTextStyle?.[position]]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: 10, marginBottom: 5 },
  text: { fontSize: 10, backgroundColor: "transparent", textAlign: "right" },
});
