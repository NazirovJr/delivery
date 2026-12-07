// Core
import { SafeAreaView } from "react-native-safe-area-context";

// Components
import ChatHeader from "@/lib/ui/screen-components/chat/header";
import ChatMain from "@/lib/ui/screen-components/chat/main";

// Hooks
import { useDastras } from "@/lib/ui/dastras";

export default function Chat() {
  // Hooks
  const { c } = useDastras();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.surface }}>
      <ChatHeader />
      <ChatMain />
    </SafeAreaView>
  );
}
