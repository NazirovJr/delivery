import { useDastras } from "@/lib/ui/dastras";
// Providers
import RestaurantProvider from "@/lib/context/global/restaurant";
import { AuthContext } from "@/lib/context/global/auth.context";
import { SoundProvider } from "@/lib/context/global/sound.context";

// Expo
import { Redirect, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useContext } from "react";

// React Native Flash Message
import FlashMessage from "react-native-flash-message";

export default function ProtectedLayout() {
  const { c, scheme } = useDastras();
  const { isInitialized, token } = useContext(AuthContext);

  if (!isInitialized) {
    return null;
  }

  if (!token) {
    return <Redirect href="/(un-protected)/login" />;
  }

  return (
    <RestaurantProvider.Provider>
      <SoundProvider>
        <>
          <Stack
            screenOptions={{
              headerShown: false,
              headerStyle: {
                backgroundColor: c.surface,
              },
              headerTitleAlign: "center",
              contentStyle: { backgroundColor: c.surface },
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          </Stack>
          <StatusBar style={scheme === "dark" ? "light" : "dark"} />
          <FlashMessage position="bottom" />
        </>
      </SoundProvider>
    </RestaurantProvider.Provider>
  );
}
