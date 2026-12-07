import { View } from "react-native";
import { DText } from "@/lib/ui/dastras";

export default function CustomScreenHeader({ title }: { title: string }) {
  return (
    <View className="w-full mx-auto justify-center items-center p-1">
      <DText variant="h3">{title}</DText>
    </View>
  );
}
