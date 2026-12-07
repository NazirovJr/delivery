// Components
import { CustomContinueButton } from "@/lib/ui/useable-components";
import { OptionRow, useDastras } from "@/lib/ui/dastras";

// Constants
import { LANGUAGES } from "@/lib/utils/constants";

// React Native Async Storage
import AsyncStorage from "@react-native-async-storage/async-storage";

// I18n
import { setAppLanguage } from "@/i18next";

// Hooks
import { useContext, useState } from "react";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useTranslation } from "react-i18next";

// Core
import { AuthContext } from "@/lib/context/global/auth.context";
import { ScrollView, View } from "react-native";

export default function LanguageMain() {
  const [isChangingLang, setIsChangingLang] = useState(false);

  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const tabBarHeight = useBottomTabBarHeight();
  const { isSelected, setIsSelected } = useContext(AuthContext);

  // Handlers
  const handleLanguageSelection = async (selectedLanguage: string) => {
    setIsSelected(selectedLanguage);
    await AsyncStorage.setItem("lang", selectedLanguage);
  };

  const handleSubmission = async () => {
    try {
      setIsChangingLang(true);
      await AsyncStorage.setItem("lang", isSelected);
      await setAppLanguage(isSelected);
      setIsChangingLang(false);
    } catch {
      setIsChangingLang(false);
    }
  };

  return (
    <View style={{ flex: 1, width: "100%", backgroundColor: c.surface }}>
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: tabBarHeight + 24 }}
      >
        {LANGUAGES.map((lng) => (
          <OptionRow
            key={lng.code}
            title={lng.value}
            sub={lng.code.toUpperCase()}
            checked={lng.code === isSelected}
            onPress={() => handleLanguageSelection(lng.code)}
          />
        ))}
      </ScrollView>

      <View style={{ paddingHorizontal: 16, marginBottom: tabBarHeight + 16 }}>
        <CustomContinueButton
          title={isChangingLang ? t("Please wait") : t("Update Language")}
          onPress={handleSubmission}
        />
      </View>
    </View>
  );
}
