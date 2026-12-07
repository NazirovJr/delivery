import { ActivityIndicator } from "react-native";
import { useDastras } from "@/lib/ui/dastras";

export default function CustomSpinner() {
  const { c } = useDastras();
  return <ActivityIndicator size="large" color={c.blue} style={{ margin: "auto", alignSelf: "center" }} />;
}
