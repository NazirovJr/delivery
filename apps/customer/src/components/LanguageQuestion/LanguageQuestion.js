import React, { useState } from 'react'
import { ScrollView, StyleSheet } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import * as Localization from 'expo-localization'
import { chooseLanguage } from '../../../i18next'
import { Button, DText, space, useDastras } from '../../ui/dastras'
import { highlightedLanguage } from '../../utils/firstLanguage'
import { languageTypes } from '../LanguageModalize/LanguageModal'

// The language is not known yet, so the texts here are not translated
const LanguageQuestion = ({ onDone }) => {
  const { c } = useDastras()
  const [chosen, setChosen] = useState(null)
  const highlighted = highlightedLanguage(Localization.getLocales()[0]?.languageCode)

  const choose = async({ code, value }) => {
    setChosen(code)
    await chooseLanguage(code, value)
    onDone()
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[ds.screen, { backgroundColor: c.surface }]}>
        <ScrollView contentContainerStyle={ds.content}>
          <DText variant='h2' accessibilityRole='header' style={ds.title}>
            <DText variant='h2' accessibilityLanguage='tg'>Забонро интихоб кунед</DText>
            {' · '}
            <DText variant='h2' accessibilityLanguage='ru'>Выберите язык</DText>
          </DText>
          {languageTypes.map((item) => (
            <Button
              key={item.code}
              variant={item.code === highlighted ? 'primary' : 'quiet'}
              size='lg'
              block
              label={item.value}
              accessibilityLabel={item.value}
              accessibilityLanguage={item.code}
              loading={chosen === item.code}
              disabled={chosen !== null}
              onPress={() => choose(item)}
            />
          ))}
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  )
}

const ds = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: space[6], gap: space[4] },
  title: { textAlign: 'center', marginBottom: space[4] }
})

export default LanguageQuestion
