import { ConfigurationContext } from "@/lib/context/global/configuration.context";
import { useOfficeChat } from "@/lib/hooks/useOfficeChat";
import { Button, DText, useDastras } from "@/lib/ui/dastras";
import { FAQs } from "@/lib/utils/constants";
import { callNumber } from "@/lib/utils/methods";
import { useRouter } from "expo-router";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { Alert, FlatList, View } from "react-native";
import HelpAccordian from "../../accordian";

export default function HelpMain() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const router = useRouter();
  const configuration = useContext(ConfigurationContext);
  const { unread } = useOfficeChat({ live: false });

  const callOffice = () => {
    const phone = configuration?.officePhone?.trim();
    if (!phone) {
      Alert.alert(t("Office phone is not set"));
      return;
    }
    callNumber(phone);
  };

  return (
    <View
      className="flex-1 w-full pb-4"
      style={{ backgroundColor: c.surface }}
    >
      <View className="flex-1 p-4">
        <FlatList
          className="flex flex-col w-[99%] ml-1 overflow-x-hidden"
          data={FAQs}
          keyExtractor={(item) => "Faq-" + item.id}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View className="h-4" />}
          renderItem={({ item }) => (
            <HelpAccordian heading={t(item.heading)}>
              <DText color="inkMuted">{t(item.description)}</DText>
            </HelpAccordian>
          )}
        />
      </View>

      <View className="w-full px-4 gap-3">
        <Button
          label={unread ? `${t("Write to the office")} (${unread})` : t("Write to the office")}
          variant="primary"
          size="lg"
          block
          icon="chat"
          onPress={() =>
            router.navigate({ pathname: "/chat", params: { office: "1" } })
          }
        />
        <Button
          label={t("Call the office")}
          variant="secondary"
          size="lg"
          block
          icon="phone"
          onPress={callOffice}
        />
      </View>
    </View>
  );
}
