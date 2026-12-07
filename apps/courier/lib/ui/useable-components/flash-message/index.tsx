import { showMessage } from "react-native-flash-message";
import { IFlashMessageComponentProps } from "@/lib/utils/interfaces/flash-message.interface";
import { colors, radius, type } from "@/lib/ui/dastras";

export default function FlashMessageComponent(
  props: IFlashMessageComponentProps,
) {
  showMessage({
    message: props.message,
    backgroundColor: colors.light.navy,
    color: colors.light.onNavy,
    position: "center",
    titleStyle: type.bodyStrong,
    style: {
      borderRadius: radius.md,
      minHeight: 50,
    },
  });
}
