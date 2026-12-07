import { colors } from "@/lib/ui/dastras";
import { IFlashMessageComponentProps } from "@/lib/utils/interfaces/flash-message.interface";
import { showMessage } from "react-native-flash-message";

export default function FlashMessageComponent(
  props: IFlashMessageComponentProps
) {
  showMessage({
    message: props.message,
    backgroundColor: colors.light.navy,
    position: "top",
    style: {
      borderRadius: 16,
      marginLeft: 20,
      marginRight: 20,
      marginTop: 30,
      minHeight: 48,
      paddingVertical: 12,
    },
    titleStyle: {
      color: colors.light.onNavy,
      fontSize: 14,
      fontFamily: "Onest-SemiBold",
      textAlign: "center",
    },
    floating: true,
  });
}
