import { Tabs } from "expo-router";
import { useTranslation } from "react-i18next";
import { DText, useDastras } from "@/lib/ui/dastras";
import { Platform, Pressable, View } from "react-native";

export default function Layout() {
  // Hooks
  const { t } = useTranslation();
  const { c } = useDastras();

  return (
    <Tabs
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
              borderBottomWidth: focused ? 2 : 0,
              borderBottomColor: focused ? c.blue : "transparent",
              paddingBottom: 8,
            }}
          >
            <DText
              variant="bodyStrong"
              color={focused ? "ink" : "inkMuted"}
              style={{ fontSize: 14 }}
            >
              {children}
            </DText>
          </View>
        ),

        tabBarButton: (props) => {
          return (
            // @ts-expect-error Pressable ref typing mismatch from tabBarButton props
            <Pressable
              {...props}
              android_ripple={{ color: "transparent" }}
              style={props.style}
            />
          );
        },
        tabBarPosition: "bottom",
        tabBarItemStyle: {
          height: 40,
          backgroundColor: "transparent",
        },

        tabBarStyle: Platform.select({
          ios: {
            position: "absolute",
            top: 0,
            height: 30,
            backgroundColor: c.surface,
            shadowColor: c.surface,
            shadowOpacity: 0,
            paddingTop: 20,
          },
          android: {
            position: "absolute",
            top: 0,
            height: 50,
            backgroundColor: c.surface,
            shadowColor: c.surface,
            shadowOpacity: 0,
            paddingTop: 20,
            elevation: 0,
          },
        }),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title:
            t("New Orders").length > 13
              ? t("New Orders").substring(0, 13).concat("..")
              : t("New Orders"),
        }}
      />
      <Tabs.Screen
        name="processing"
        options={{
          title:
            t("Processing").length > 13
              ? t("Processing").substring(0, 13).concat("..")
              : t("Processing"),
        }}
      />
      <Tabs.Screen
        name="delivered"
        options={{
          title:
            t("Delivered").length > 13
              ? t("Delivered").substring(0, 13).concat("..")
              : t("Delivered"),
        }}
      />
    </Tabs>
  );
}
