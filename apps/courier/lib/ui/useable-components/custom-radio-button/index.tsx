import { ICustomRadioButtonProps } from "@/lib/utils/interfaces/custom-radio-button.interface";
import { TouchableOpacity, TouchableOpacityProps, View } from "react-native";
import { DText, useDastras } from "@/lib/ui/dastras";

export default function CustomRadioButton({
  isSelected,
  label,
  showLabel,
  ...props
}: ICustomRadioButtonProps & TouchableOpacityProps) {
  const { c } = useDastras();

  return (
    <TouchableOpacity
      {...props}
      accessibilityRole="radio"
      accessibilityState={{ selected: !!isSelected }}
      className="flex flex-row items-center gap-3 min-h-[44px]"
    >
      {showLabel && label && <DText variant="body">{label}</DText>}
      <View
        className="border-2 rounded-full w-6 h-6 items-center justify-center"
        style={{ borderColor: isSelected ? c.blue : c.line }}
      >
        <View
          className="rounded-full w-3 h-3"
          style={{ backgroundColor: isSelected ? c.blue : "transparent" }}
        />
      </View>
    </TouchableOpacity>
  );
}
