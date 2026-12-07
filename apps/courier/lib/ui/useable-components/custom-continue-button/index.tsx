import { StyleProp, ViewStyle } from "react-native";
import { Button } from "@/lib/ui/dastras";

export default function CustomContinueButton({
  title,
  onPress,
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Button
      label={title}
      variant="primary"
      size="lg"
      block
      onPress={onPress}
      disabled={disabled}
      style={[{ marginTop: 24 }, style]}
    />
  );
}
