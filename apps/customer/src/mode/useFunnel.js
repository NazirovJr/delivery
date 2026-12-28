import { gql, useApolloClient } from '@apollo/client'
import { useContext, useEffect, useRef } from 'react'
import { AppState } from 'react-native'

import { countStep } from '../apollo/mutations'
import UserContext from '../context/User'
import { connectFunnel, reachStep } from '../utils/funnel'

const COUNT_STEP = gql`
  ${countStep}
`

const useFunnel = () => {
  const client = useApolloClient()
  const { cartCount } = useContext(UserContext)
  const lastCount = useRef(null)

  useEffect(() => {
    // A lost count is not worth a retry or a message
    connectFunnel((step) => client.mutate({ mutation: COUNT_STEP, variables: { step }, fetchPolicy: 'no-cache' }).catch(() => {}))
    reachStep('opened')
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && reachStep('opened'))
    return () => subscription.remove()
  }, [client])

  useEffect(() => {
    // The first value is the cart saved by an earlier visit
    if (lastCount.current !== null && cartCount > lastCount.current) reachStep('added')
    lastCount.current = cartCount
  }, [cartCount])
}

export default useFunnel
