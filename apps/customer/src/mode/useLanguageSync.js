import { gql, useApolloClient } from '@apollo/client'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { updateLanguage } from '../apollo/mutations'
import { currentLanguage } from '../../i18next'
import { logger } from '@dastras/core'

const UPDATE_LANGUAGE = gql`
  ${updateLanguage}
`

// Pushes and SMS come from the server, so it has to know the language of the signed-in user
const useLanguageSync = (userId) => {
  const client = useApolloClient()
  const { i18n } = useTranslation()

  useEffect(() => {
    if (!userId) return
    client
      .mutate({ mutation: UPDATE_LANGUAGE, variables: { language: currentLanguage() } })
      .catch(() => logger.warn('Saving the language failed'))
  }, [client, userId, i18n.language])
}

export default useLanguageSync
