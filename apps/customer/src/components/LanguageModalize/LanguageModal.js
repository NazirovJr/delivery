import React, { useState, useEffect } from 'react'
import { View, Modal, Pressable, ScrollView, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import * as Localization from 'expo-localization'
import AsyncStorage from '@react-native-async-storage/async-storage'
import i18next from 'i18next'
import { useTranslation } from 'react-i18next'
import { Button, DText, IconButton, OptionRow, SheetRibbon, radius, space, useDastras } from '../../ui/dastras'
import { logger } from '@dastras/core'

export const languageTypes = [
  { value: 'Тоҷикӣ', code: 'tg', index: 0 },
  { value: 'Русский', code: 'ru', index: 1 },
  { value: 'English', code: 'en', index: 2 }
]

const LanguageModal = ({ modalVisible, setModalVisible, showCrossButton, dontClose }) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()
  const [activeRadio, activeRadioSetter] = useState(0)
  const [loadinglang, setLoadingLang] = useState(false)
  const [languageName, languageNameSetter] = useState('English')

  useEffect(() => {
    if (modalVisible) {
      determineInitialLanguage()
    }
  }, [modalVisible])

  async function determineInitialLanguage() {
    try {
      // First, check for stored language
      const storedLanguageCode = await AsyncStorage.getItem('enatega-language')

      // Get system language
      const systemLanguageCode = Localization?.locale?.split('-')[0]

      // Available language codes
      const availableLanguageCodes = languageTypes.map((lang) => lang.code)

      // Determine which language to use
      let languageToUse = 'ru'

      if (availableLanguageCodes.includes(storedLanguageCode)) {
        // Stored language, if still supported
        languageToUse = storedLanguageCode
      } else if (availableLanguageCodes.includes(systemLanguageCode)) {
        // Use system language if it's available
        languageToUse = systemLanguageCode
      }

      // Find the index and name of the language
      const selectedLanguage = languageTypes.find((lang) => lang.code === languageToUse)

      if (selectedLanguage) {
        activeRadioSetter(selectedLanguage.index)
        languageNameSetter(selectedLanguage.value)
      }
    } catch (error) {
      logger.error('Error determining initial language', error)
    }
  }

  async function onSelectedLanguage() {
    try {
      setLoadingLang(true)
      const languageInd = activeRadio
      const languageCode = languageTypes[languageInd].code
      const languageVal = languageTypes[languageInd].value

      // Save language preferences
      await AsyncStorage.setItem('enatega-language', languageCode)
      await AsyncStorage.setItem('enatega-language-name', languageVal)

      // Change app language
      i18next.changeLanguage(languageCode)
      languageNameSetter(languageVal)
    } catch (error) {
      logger.error('Error during language selection', error)
    } finally {
      setLoadingLang(false)
      setModalVisible(!modalVisible)
    }
  }

  const handleClose = () => {
    if (!dontClose) {
      setModalVisible(false)
    }
  }

  return (
    <Modal animationType='slide' transparent visible={modalVisible} onRequestClose={handleClose}>
      <View style={ds.layout}>
        <Pressable style={[StyleSheet.absoluteFill, ds.backdrop]} onPress={handleClose} />
        <View style={[ds.sheet, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(insets.bottom, space[4]) }, shadow.float]}>
          <SheetRibbon />
          <View style={ds.head}>
            <DText variant='h2' style={{ flex: 1 }}>{t('selectLanguage')}</DText>
            {showCrossButton && <IconButton icon='close' variant='ghost' label={t('dsBack')} onPress={handleClose} />}
          </View>
          <DText color='inkMuted'>{t('description0')}</DText>

          <ScrollView style={ds.list} contentContainerStyle={ds.listContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps='handled'>
            {languageTypes.map((item) => (
              <OptionRow key={item.code} title={item.value} checked={activeRadio === item.index} onPress={() => activeRadioSetter(item.index)} />
            ))}
          </ScrollView>

          <Button variant='primary' size='lg' block label={t('continueBtn')} loading={loadinglang} disabled={loadinglang} onPress={onSelectedLanguage} />
        </View>
      </View>
    </Modal>
  )
}

const ds = StyleSheet.create({
  layout: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(12, 26, 79, 0.55)' },
  sheet: { padding: space[4], paddingTop: space[6], gap: space[3], borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  list: { maxHeight: '50%', flexGrow: 0 },
  listContent: { gap: space[2] }
})

export default LanguageModal
