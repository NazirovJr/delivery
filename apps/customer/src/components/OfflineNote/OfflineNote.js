import React, { useCallback, useSyncExternalStore } from 'react'
import { StyleSheet, View } from 'react-native'
import { useFocusEffect } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { OfflineBanner, fmtDayMonth, fmtTime, isToday, useIsOnline } from '@dastras/core'
import { dataTimes } from '../../apollo/dataTimes'
import { DText, space, useDastras } from '../../ui/dastras'

// Notes on focused screens: while there is one, the app-wide banner would say the same thing twice
let shown = 0
const listeners = new Set()
const change = (by) => {
  shown += by
  listeners.forEach((listener) => listener())
}
const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function AppOfflineBanner() {
  const { t } = useTranslation()
  const noted = useSyncExternalStore(subscribe, () => shown > 0)
  return noted ? null : <OfflineBanner label={t('dsNoConnection')} />
}

// The offline line under a screen header; `keys` name the data on screen (utils/dataTime)
const OfflineNote = ({ keys = [], style }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const online = useIsOnline()
  const at = useSyncExternalStore(dataTimes.subscribe, () => dataTimes.latest(keys))

  useFocusEffect(
    useCallback(() => {
      if (online) return undefined
      change(1)
      return () => change(-1)
    }, [online])
  )

  if (online) return null
  const time = at && (isToday(at) ? fmtTime(at) : `${fmtDayMonth(at)} ${fmtTime(at)}`)
  return (
    <View style={[styles.box, { backgroundColor: c.dangerSoft }, style]} accessibilityRole='alert'>
      <DText variant='caption' align='center'>{time ? t('dsOfflineDataAt', { time }) : t('dsOffline')}</DText>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { paddingHorizontal: space[4], paddingVertical: space[2] }
})

export default OfflineNote
