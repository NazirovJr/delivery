import React, { useMemo } from 'react'
import { useQuery } from '@apollo/client'
import gql from 'graphql-tag'

import { getConfiguration } from '../apollo/queries'

const GETCONFIGURATION = gql`
  ${getConfiguration}
`

// Module-level constant so the fallback keeps a stable reference across renders
// instead of being recreated on every render (PERF-002).
const FALLBACK_CONFIGURATION = {
  currency: '',
  currencySymbol: '',
  deliveryRate: 10,
  costType: 'perKM',
  enableCustomerDemoMode: false,
  customerDemoZoneId: null
}

const ConfigurationContext = React.createContext({})

export const ConfigurationProvider = props => {
  const { loading, data } = useQuery(GETCONFIGURATION)

  // The saved copy is enough to open the app; the fresh one replaces it when the server answers
  const configuration = useMemo(
    () =>
      data?.configuration
        ? { ...data.configuration, isConfigurationLoaded: true }
        : { ...FALLBACK_CONFIGURATION, isConfigurationLoaded: !loading },
    [loading, data?.configuration]
  )

  return (
    <ConfigurationContext.Provider value={configuration}>
      {props?.children}
    </ConfigurationContext.Provider>
  )
}
export const ConfigurationConsumer = ConfigurationContext.Consumer
export default ConfigurationContext
