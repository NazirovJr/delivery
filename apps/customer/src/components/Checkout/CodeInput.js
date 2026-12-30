import React, { useRef } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Button, radius, space, useDastras } from '../../ui/dastras'
import { FieldError } from './FieldError'

// A short value with its «apply» button (tip, promo code)
export const CodeInput = ({ onApply, loading, value, placeholder, error, ...props }) => {
  const input = useRef(null)
  const { t } = useTranslation()
  const { c } = useDastras()
  return (
    <View style={ds.block}>
      <TextInput
        {...props}
        ref={input}
        value={value}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        placeholderTextColor={c.inkMuted}
        style={[ds.input, { color: c.ink, borderColor: error ? c.danger : c.line, backgroundColor: c.surface }]}
      />
      <FieldError message={error} />
      <Button variant='quiet' block label={t('apply')} loading={loading} onPress={() => { if (!value) input.current?.focus(); onApply() }} />
    </View>
  )
}

const ds = StyleSheet.create({
  block: { gap: space[2] },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: space[3], fontFamily: 'Onest-Regular', fontSize: 15 }
})
