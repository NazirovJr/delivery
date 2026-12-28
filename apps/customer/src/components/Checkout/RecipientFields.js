import React from 'react'
import { View, TextInput, StyleSheet } from 'react-native'
import { Button, DText, OptionRow, radius, space, useDastras } from '../../ui/dastras'

// "Order for someone else": toggle plus name/phone of the recipient. `always` hides the toggle (parcels).
export const RecipientFields = ({ forOther, onToggle, always, name, setName, phone, setPhone, errors, last, onUseLast, hint, t }) => {
  const { c } = useDastras()
  const input = (error) => [ds.input, { color: c.ink, borderColor: error ? c.danger : c.line, backgroundColor: c.surface }]
  return (
    <View style={ds.block}>
      {!always && <OptionRow icon='user' title={t('dsOrderForOther')} multiple checked={forOther} hideControl={false} onPress={onToggle} />}
      {(forOther || always) && (
        <>
          {!!last && !name && <Button variant='ghost' size='sm' label={`${t('dsUseLastRecipient')}: ${last.name}`} onPress={onUseLast} />}
          <DText variant='label' color='inkMuted'>{t('dsRecipientName')}</DText>
          <TextInput value={name} onChangeText={setName} placeholder={t('dsRecipientName')} placeholderTextColor={c.inkMuted} autoComplete='name' style={input(errors.name)} />
          {!!errors.name && <DText variant='caption' style={{ color: c.danger }}>{errors.name}</DText>}
          <DText variant='label' color='inkMuted'>{t('dsRecipientPhone')}</DText>
          <TextInput value={phone} onChangeText={setPhone} keyboardType='phone-pad' placeholder='+992 ...' placeholderTextColor={c.inkMuted} style={input(errors.phone)} />
          {!!errors.phone && <DText variant='caption' style={{ color: c.danger }}>{errors.phone}</DText>}
          <DText variant='caption' color='inkMuted'>{hint || t('dsRecipientHint')}</DText>
        </>
      )}
    </View>
  )
}

const ds = StyleSheet.create({
  block: { gap: space[2] },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: space[3], fontFamily: 'Onest-Regular', fontSize: 15 }
})
