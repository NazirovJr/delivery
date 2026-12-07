import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { DText, Icon, space, useDastras } from '../../ui/dastras'

export const Instructions = ({ theme, title, message }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  if (!message) return null
  const isRTL = !!theme?.isRTL
  const align = { textAlign: isRTL ? 'right' : 'left' }
  return (<View style={[ds.row, { flexDirection: isRTL ? 'row-reverse' : 'row', borderBottomColor: c.line }]}>
        <Icon name='chat' size={22} color={c.inkMuted} />
        <View style={ds.copy}>
            <DText variant='caption' color='inkMuted' style={align}>{t(title)}</DText>
            <DText variant='bodyStrong' numberOfLines={3} style={align}>{message}</DText>
        </View>
    </View>)
}

const ds = StyleSheet.create({
  row: { alignItems: 'center', gap: space[3], paddingVertical: space[3], borderBottomWidth: StyleSheet.hairlineWidth },
  copy: { flex: 1, gap: 2 }
})
