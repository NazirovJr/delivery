import { ActivityIndicator } from "react-native";
// Constants
import { useDastras } from "@/lib/ui/dastras";
//Interface
import { ISpinnerComponentProps } from "@/lib/utils/interfaces";
function SpinnerComponent(props: ISpinnerComponentProps) {
  const { c } = useDastras();
  return (
    <ActivityIndicator
      size="small"
      color={props.color ?? c.blue}
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
      }}
    />
  );
}

export default SpinnerComponent;
