import { CustomSwitchProps } from "@/lib/utils/interfaces/custom-input-switch";
import { Pressable, View } from "react-native";
import { Icon, useDastras } from "@/lib/ui/dastras";

const CustomSwitch = ({ value, onToggle, isDisabled }: CustomSwitchProps) => {
  const { c } = useDastras();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: !!value, disabled: !!isDisabled }}
      disabled={isDisabled}
      hitSlop={8}
      onPress={() => onToggle(!value)}
      style={{ opacity: isDisabled ? 0.4 : 1 }}
    >
      <View
        className="w-14 h-8 rounded-full justify-center px-1"
        style={{ backgroundColor: value ? c.blue : c.surfaceSunken }}
      >
        <View
          className="rounded-full h-6 w-6 items-center justify-center"
          style={{
            backgroundColor: value ? c.onBlue : c.surfaceRaised,
            alignSelf: value ? "flex-end" : "flex-start",
            borderWidth: value ? 0 : 1,
            borderColor: c.line,
          }}
        >
          {value ? <Icon name="check" size={14} strokeWidth={2.6} color={c.blue} /> : null}
        </View>
      </View>
    </Pressable>
  );
};

export default CustomSwitch;
