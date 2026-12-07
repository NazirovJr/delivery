import { Icon, useDastras } from "@/lib/ui/dastras";
import { CustomSwitchProps } from "@/lib/utils/interfaces/custom-input-switch";
import { Pressable, View } from "react-native";

const CustomSwitch = ({ value, onToggle, isDisabled }: CustomSwitchProps) => {
  const { c } = useDastras();

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: !!value, disabled: !!isDisabled }}
      disabled={isDisabled}
      hitSlop={8}
      onPress={() => onToggle(!value)}
      style={{ minHeight: 44, justifyContent: "center", opacity: isDisabled ? 0.4 : 1 }}
    >
      <View
        style={{
          width: 56,
          height: 32,
          borderRadius: 16,
          padding: 3,
          justifyContent: "center",
          backgroundColor: value ? c.blue : c.surfaceSunken,
          borderWidth: value ? 0 : 1,
          borderColor: c.line,
        }}
      >
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 13,
            alignItems: "center",
            justifyContent: "center",
            alignSelf: value ? "flex-end" : "flex-start",
            backgroundColor: value ? c.onBlue : c.inkMuted,
          }}
        >
          <Icon name={value ? "check" : "close"} size={14} strokeWidth={2.4} color={value ? c.blue : c.surfaceRaised} />
        </View>
      </View>
    </Pressable>
  );
};

export default CustomSwitch;
