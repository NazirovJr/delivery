import React from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Button, radius, space, useDastras } from '../../ui/dastras'

// A short value with its «apply» button (tip, promo code)
export const CodeInput = ({ onApply, loading, value, placeholder, ...props }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  return (
    <View style={ds.block}>
      <TextInput
        {...props}
        value={value}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        placeholderTextColor={c.inkMuted}
        style={[ds.input, { color: c.ink, borderColor: c.line, backgroundColor: c.surface }]}
      />
      <Button variant='quiet' block label={t('apply')} disabled={!value} loading={loading} onPress={onApply} />
    </View>
  )
}

const ds = StyleSheet.create({
  block: { gap: space[2] },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: space[3], fontFamily: 'Onest-Regular', fontSize: 15 }
})
