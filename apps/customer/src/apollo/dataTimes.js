import AsyncStorage from '@react-native-async-storage/async-storage'
import { ApolloLink } from '@apollo/client'
import { logger } from '@dastras/core'
import { createDataTimes, dataTimeKey } from '../utils/dataTime'

export const dataTimes = createDataTimes({
  storage: AsyncStorage,
  storageKey: 'data-times:customer',
  onError: (error) => logger.warn('Data time storage failed', error)
})
dataTimes.load()

export const dataTimeLink = new ApolloLink((operation, forward) =>
  forward(operation).map((result) => {
    if (result.data && !result.errors?.length) dataTimes.record(dataTimeKey(operation.operationName, operation.variables))
    return result
  })
)
