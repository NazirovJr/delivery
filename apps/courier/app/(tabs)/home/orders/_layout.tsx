// Expo
import { Tabs } from "expo-router";

// Core
import { Platform, Pressable, View } from "react-native";

// Hooks
import { DText, useDastras } from "@/lib/ui/dastras";
import { useTranslation } from "react-i18next";

export default function Layout() {
  // Hooks
  const { t } = useTranslation();
  const { c } = useDastras();
  return (
    <Tabs
      // initialRouteName="processing"
      screenOptions={{
        tabBarIcon: () => null,
        tabBarActiveTintColor: c.blue,

        headerShown: false,
        tabBarIconStyle: {
          display: "none",
        },
        tabBarLabel: ({ children, focused }) => (
          <View
            className="w-full"
            style={{
              alignItems: "center",
              borderBottomWidth: 3,
              borderBottomColor: focused ? c.blue : "transparent",
              paddingBottom: 8,
              backgroundColor: c.surface,
            }}
          >
            <DText variant="bodyStrong" color={focused ? "ink" : "inkMuted"}>
              {children}
            </DText>
          </View>
        ),

        tabBarButton: (props) => {
          return (
            <Pressable
              {...props}
              android_ripple={{ color: "transparent" }} // Remove ripple on Android
              style={({ pressed }) => [
                props.style,
                { opacity: pressed ? 1 : 1 }, // Remove opacity change on iOS
              ]}
            />
          );
        },
        tabBarPosition: "bottom",
        tabBarItemStyle: {
          height: 44,
          // backgroundColor: "transparent",
          backgroundColor: c.surface,
        },

        tabBarStyle: Platform.select({
          ios: {
            position: "absolute",
            top: 0,
            height: 30,
            shadowColor: "white",
            shadowOpacity: 0,
            backgroundColor: c.surface,
            paddingTop: 20,
            color: c.ink,
          },
          android: {
            position: "absolute",
            top: 0,
            height: 50,
            shadowColor: "white",
            shadowOpacity: 0,
            paddingTop: 20,
            backgroundColor: c.surface,
            elevation: 0,
            color: c.ink,
          },
        }),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t("New Orders"),
        }}
      />
      <Tabs.Screen
        name="processing"
        options={{
          title: t("Processing"),
        }}
      />
      <Tabs.Screen
        name="delivered"
        options={{
          title: t("Delivered"),
        }}
      />
    </Tabs>
  );
}
