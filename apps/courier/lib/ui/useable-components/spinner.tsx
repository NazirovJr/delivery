// Core
import { ActivityIndicator } from "react-native";

//Interface
import { ISpinnerComponentProps } from "@/lib/utils/interfaces";

// Hooks
import { useDastras } from "@/lib/ui/dastras";
function SpinnerComponent(props: ISpinnerComponentProps) {
  // Hooks
  const { c } = useDastras();
  return (
    <ActivityIndicator
      size={props.size ?? "small"}
      color={props.color ? props.color : c.blue}
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center"
      }}
    />
  );
}

export default SpinnerComponent;
