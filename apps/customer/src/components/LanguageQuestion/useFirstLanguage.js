import { useEffect, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { logger } from '@dastras/core'
import { needsLanguageQuestion } from '../../utils/firstLanguage'
import { getToken } from '../../utils/secureToken'

// null until the storage has answered: nothing of the app may show before that
export default function useFirstLanguage() {
  const [ask, setAsk] = useState(null)

  useEffect(() => {
    const check = async() => {
      try {
        const stored = await AsyncStorage.getItem('enatega-language')
        setAsk(needsLanguageQuestion(stored, stored ? null : await getToken()))
      } catch (error) {
        logger.warn('Unable to read the saved language', error)
        setAsk(false)
      }
    }
    check()
  }, [])

  return [ask, () => setAsk(false)]
}
