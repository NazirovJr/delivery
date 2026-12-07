import { ReactNode } from "react";
import { Modal, Pressable, View } from "react-native";

interface IBottomSheetModalProps {
  isVisible?: boolean;
  // Omit for a non-dismissable dialog (backdrop tap and back button do nothing).
  onClose?: () => void;
  placement?: "bottom" | "center";
  children: ReactNode;
}

// Plain RN Modal: react-native-modal's animatable animations don't repaint
// the dialog window until the next touch on RN 0.81 / reanimated 4 (Android).
export default function BottomSheetModal({
  isVisible,
  onClose,
  placement = "bottom",
  children,
}: IBottomSheetModalProps) {
  const center = placement === "center";
  return (
    <Modal
      visible={!!isVisible}
      transparent
      animationType={center ? "fade" : "slide"}
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => onClose?.()}
    >
      <View
        style={{
          flex: 1,
          justifyContent: center ? "center" : "flex-end",
          paddingHorizontal: center ? 20 : 0,
        }}
      >
        <Pressable
          onPress={onClose}
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: "rgba(0,0,0,0.5)",
          }}
        />
        {children}
      </View>
    </Modal>
  );
}
