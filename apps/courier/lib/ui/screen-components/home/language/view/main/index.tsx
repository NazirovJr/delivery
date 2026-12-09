// Constants
import { Button, OptionRow, useDastras } from "@/lib/ui/dastras";
import { LANGUAGES } from "@/lib/utils/constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import i18next, { changeLanguage } from "i18next";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

// Core
import { ScrollView, View } from "react-native";
import { logger } from "@dastras/core";

export default function LanguageMain() {
  // States
  const [isSelected, setIsSelected] = useState(i18next.language);
  const [isChangingLang, setIsChangingLang] = useState(false);

  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();

  // Handlers
  const handleLanguageSelection = async (selectedLanguage: string) => {
    setIsSelected(selectedLanguage);
    await AsyncStorage.setItem("enatega-language", selectedLanguage);
  };
  const handleSetCurrentLanguage = async () => {
    try {
      const lng = await AsyncStorage.getItem("enatega-language");
      if (lng && LANGUAGES.some((l) => l.code === lng)) {
        setIsSelected(lng);
      }
    } catch (error) {
      logger.error("Language change failed", error);
    }
  };
  const handleSubmission = async () => {
    try {
      setIsChangingLang(true);
      await AsyncStorage.setItem("enatega-language", isSelected);
      changeLanguage(isSelected);
      setIsChangingLang(false);
    } catch (e) {
      logger.error("Language change failed", e);
    }
  };

  // UseEffects
  useEffect(() => {
    handleSetCurrentLanguage();
  }, [isSelected]);

  return (
    <View className="flex-1 w-full" style={{ backgroundColor: c.surface }}>
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 20 }}
      >
        {LANGUAGES.map((lng, index) => (
          <OptionRow
            key={`lng-${index}`}
            title={lng.value}
            sub={lng.code.toUpperCase()}
            checked={lng.code === isSelected}
            onPress={() => handleLanguageSelection(lng.code)}
          />
        ))}
      </ScrollView>

      <View className="px-4 pb-6">
        <Button
          label={isChangingLang ? t("Please wait") : t("Update Language")}
          variant="primary"
          size="lg"
          block
          loading={isChangingLang}
          onPress={handleSubmission}
        />
      </View>
    </View>
  );
}
