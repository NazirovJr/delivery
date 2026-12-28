import { Alert } from 'react-native'

// A cart holds one merchant: ask before the goods of another one are thrown away
export default function askReplaceCart(t, onReplace, onKeep) {
  Alert.alert(t('otherCafeTitle'), t('otherCafeText'), [
    { text: t('otherCafeKeep'), style: 'cancel', onPress: onKeep },
    { text: t('otherCafeReplace'), style: 'destructive', onPress: onReplace }
  ], { cancelable: false })
}
