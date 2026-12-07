import { radius, type, useDastras } from "@/lib/ui/dastras";
import { StyleProp, TextInput, TextInputProps, TextStyle } from "react-native";

// 52px field in the kit's SearchField style: radius.md, line border.
export default function TextField({ style, ...rest }: TextInputProps & { style?: StyleProp<TextStyle> }) {
  const { c } = useDastras();
  return (
    <TextInput
      placeholderTextColor={c.inkMuted}
      {...rest}
      style={[
        type.body,
        {
          height: 52,
          paddingHorizontal: 16,
          borderWidth: 1,
          borderRadius: radius.md,
          borderColor: c.line,
          backgroundColor: c.surfaceRaised,
          color: c.ink,
        },
        style,
      ]}
    />
  );
}
