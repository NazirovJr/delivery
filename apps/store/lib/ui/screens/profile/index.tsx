// Components
import { useDastras } from "@/lib/ui/dastras";
import { View } from "react-native";
import ProfileHeader from "../../screen-components/profile/header";
import ProfileMain from "../../screen-components/profile/view/main";

export default function ComponentName() {
  const { c } = useDastras();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <ProfileHeader />
      <ProfileMain />
    </View>
  );
}
