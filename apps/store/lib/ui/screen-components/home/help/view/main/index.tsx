import { Button, DText, useDastras } from "@/lib/ui/dastras";
import { FAQs } from "@/lib/utils/constants";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import * as Linking from "expo-linking";
import { useFocusEffect } from "expo-router";
import { useTranslation } from "react-i18next";
import {
  FlatList,
  Platform,
  StatusBar,
  View,
} from "react-native";
import HelpAccordian from "../../accordian";

const ItemSeparator = () => <View className="h-4" />;

export default function HelpMain() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const tabBarHeight = useBottomTabBarHeight();

  const openWhatsAppStore = () => {
    const appStoreUrl =
      "https://apps.apple.com/app/whatsapp-messenger/id310633997";
    const playStoreUrl =
      "https://play.google.com/store/apps/details?id=com.whatsapp";

    const storeUrl = Platform.OS === "ios" ? appStoreUrl : playStoreUrl;

    Linking.canOpenURL(storeUrl)
      .then((supported) => {
        if (supported) {
          Linking.openURL(storeUrl);
        }
      })
      .catch(() => {});
  };

  const openWhatsAppChat = async () => {
    try {
      const phoneNumber = "+1(307)776%E2%80%918999";

      if (Platform.OS === "android") {
        const androidUrl = `whatsapp://send?phone=${phoneNumber}`;
        const status = await Linking.openURL(androidUrl);

        if (!status) {
          openWhatsAppStore();
        }
      } else if (Platform.OS === "ios") {
        const iosUrl = `https://wa.me/${phoneNumber.replace("+", "")}`;

        const supported = await Linking.canOpenURL(iosUrl);
        if (supported) {
          await Linking.openURL(iosUrl);
        } else {
          openWhatsAppStore();
        }
      }
    } catch {
      openWhatsAppStore();
    }
  };

  useFocusEffect(() => {
    if (Platform.OS === "android") {
      StatusBar.setBackgroundColor(c.surface);
    }
  });

  const renderFaqItem = ({ item }: { item: (typeof FAQs)[number] }) => (
    <HelpAccordian heading={t(item.heading)}>
      <DText color="inkMuted">{t(item.description)}</DText>
    </HelpAccordian>
  );

  return (
    <View style={{ flex: 1, width: "100%", backgroundColor: c.surface }}>
      <View style={{ flex: 1, padding: 16 }}>
        <FlatList
          data={FAQs}
          keyExtractor={(item) => "Faq-" + item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 24 }}
          ItemSeparatorComponent={ItemSeparator}
          renderItem={({ item }) => renderFaqItem({ item })}
        />
      </View>

      <View style={{ paddingHorizontal: 16, marginBottom: tabBarHeight + 16 }}>
        <Button
          label={t("whatsAppText")}
          variant="primary"
          size="lg"
          block
          icon="chat"
          onPress={openWhatsAppChat}
        />
      </View>
    </View>
  );
}
