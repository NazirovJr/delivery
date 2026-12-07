import React from 'react'
import { View, TextInput, StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Chip, ChipRow, DText, IconButton, radius, space, useDastras } from '../../ui/dastras'

export const ADDRESS_LABELS = [
  { title: 'Home', value: 'Home', icon: 'home' },
  { title: 'Work', value: 'Work', icon: 'bag' },
  { title: 'Other', value: 'Other', icon: 'pin' }
]

function Field({ label, error, children }) {
  const { c } = useDastras()
  return (
    <View style={{ gap: space[1] }}>
      <DText variant='label' color='inkMuted'>{label}</DText>
      <View style={[ds.field, { backgroundColor: c.surfaceRaised, borderColor: error ? c.danger : c.line }]}>{children}</View>
      {error ? <DText variant='caption' color='danger'>{error}</DText> : null}
    </View>
  )
}

// Address, details and type fields shared by NewAddress and EditAddress.
export default function AddressForm({
  address,
  addressError,
  onChangeAddress,
  onBlurAddress,
  onOpenSearch,
  details,
  detailsError,
  onChangeDetails,
  onBlurDetails,
  label,
  onChangeLabel
}) {
  const { t } = useTranslation()
  const { c } = useDastras()
  return (
    <View style={ds.form}>
      <Field label={t('fullDeliveryAddress')} error={addressError}>
        <TextInput
          style={[ds.input, { color: c.ink }]}
          placeholder={t('deliveryAddress')}
          placeholderTextColor={c.inkMuted}
          value={address}
          onChangeText={onChangeAddress}
          onBlur={onBlurAddress}
          maxLength={100}
          accessibilityLabel={t('fullDeliveryAddress')}
        />
        <IconButton icon='edit' variant='ghost' size='sm' label={t('edit')} onPress={onOpenSearch} />
      </Field>
      <Field label={t('deliveryDetails')} error={detailsError}>
        <TextInput
          style={[ds.input, { color: c.ink }]}
          placeholder={t('aptFloor')}
          placeholderTextColor={c.inkMuted}
          value={details}
          onChangeText={onChangeDetails}
          onBlur={onBlurDetails}
          maxLength={30}
          accessibilityLabel={t('deliveryDetails')}
        />
      </Field>
      <View style={{ gap: space[2] }}>
        <DText variant='label' color='inkMuted'>{t('addLabel')}</DText>
        <ChipRow style={{ paddingHorizontal: 0 }}>
          {ADDRESS_LABELS.map((item) => (
            <Chip key={item.value} icon={item.icon} label={t(item.title)} selected={label === item.value} onPress={() => onChangeLabel(item.value)} />
          ))}
        </ChipRow>
      </View>
    </View>
  )
}

const ds = StyleSheet.create({
  form: { gap: space[4] },
  field: { height: 56, flexDirection: 'row', alignItems: 'center', gap: space[2], borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3] },
  input: { flex: 1, fontFamily: 'Onest-Medium', fontSize: 16, paddingVertical: 0 }
})
