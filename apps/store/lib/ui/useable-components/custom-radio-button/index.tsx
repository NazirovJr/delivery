import { DText, useDastras } from "@/lib/ui/dastras";
import { ICustomRadioButtonProps } from "@/lib/utils/interfaces/custom-radio-button.interface";
import { TouchableOpacity, TouchableOpacityProps, View } from "react-native";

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
      style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}
    >
      {showLabel && label && <DText>{label}</DText>}
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 12,
          borderWidth: 2,
          borderColor: isSelected ? c.blue : c.line,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {isSelected ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.blue }} /> : null}
      </View>
    </TouchableOpacity>
  );
}
