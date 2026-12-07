import { Linking, Alert, Platform } from 'react-native'
import i18next from 'i18next'

// No canOpenURL here: on Android 11+ it reports tel: as unsupported unless the manifest declares it.
export const callNumber = phone => {
  const digits = (phone || '').replace(/[^\d+]/g, '')
  if (!digits) {
    Alert.alert(i18next.t('dsNoCourierPhone'))
    return
  }
  Linking.openURL(`${Platform.OS === 'ios' ? 'telprompt' : 'tel'}:${digits}`).catch(() => Alert.alert(i18next.t('dsCallFailed')))
}
