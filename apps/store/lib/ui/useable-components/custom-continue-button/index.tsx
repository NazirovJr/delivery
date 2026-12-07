import { Button } from "@/lib/ui/dastras";
import { TouchableOpacityProps } from "react-native-gesture-handler";

export default function CustomContinueButton({
  title,
  isLoading,
  disabled,
  onPress,
}: { title: string; isLoading?: boolean } & TouchableOpacityProps) {
  return (
    <Button
      label={title}
      variant="primary"
      size="lg"
      block
      loading={isLoading}
      disabled={disabled}
      onPress={onPress as never}
      style={{ marginTop: 32 }}
    />
  );
}
