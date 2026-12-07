import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { AppBar, useDastras } from '../../dastras'

// Legacy header API kept for older screens; renders the Dastras AppBar.
const ScreenHeader = ({
  title,
  onBack,
  showBack = true,
  right,
  includeTopInset = true,
  border = false,
  backAccessibilityLabel,
  style
}) => {
  const navigation = useNavigation()
  const insets = useSafeAreaInsets()
  const { t } = useTranslation()
  const { c } = useDastras()

  const handleBack = () => {
    if (onBack) return onBack()
    if (navigation.canGoBack()) navigation.goBack()
  }

  return (
    <View
      style={[
        { backgroundColor: c.surface },
        includeTopInset && { paddingTop: insets.top },
        border && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line },
        style
      ]}
    >
      <AppBar
        title={title}
        onBack={showBack ? handleBack : undefined}
        backLabel={backAccessibilityLabel ?? t('dsBack')}
        actions={right}
      />
    </View>
  )
}

export default ScreenHeader
