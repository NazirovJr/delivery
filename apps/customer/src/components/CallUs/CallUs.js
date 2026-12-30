import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useQuery } from '@apollo/client'
import gql from 'graphql-tag'
import { useTranslation } from 'react-i18next'
import { getConfiguration } from '../../apollo/queries'
import { callNumber } from '../../utils/callNumber'
import { storeCall } from '../../utils/storeCall'
import { Button, DText, space } from '../../ui/dastras'

const GETCONFIGURATION = gql`
  ${getConfiguration}
`

// "Call us" with working hours; for an order from a cafe or shop also a call to it. `note` says why to call,
// `quiet` keeps the button below the main choice of the screen.
const CallUs = ({ order, style, note, quiet }) => {
  const { t } = useTranslation()
  // cache-first: the saved number must work without internet (the context drops it on a network error)
  const { data } = useQuery(GETCONFIGURATION, { fetchPolicy: 'cache-first' })
  const officePhone = data?.configuration?.officePhone
  const hours = data?.configuration?.officeHours
  const store = storeCall(order)
  if (!officePhone && !store) return null

  return (
    <View style={[styles.box, style]}>
      {!!officePhone && !!note && <DText variant='bodyStrong' align='center'>{note}</DText>}
      {!!officePhone && <Button variant={quiet ? 'quiet' : 'secondary'} block icon='phone' label={t('dsCallUs')} onPress={() => callNumber(officePhone)} />}
      {!!officePhone && !!hours && <DText variant='caption' color='inkMuted' align='center'>{t('dsOfficeHours', { hours })}</DText>}
      {!!store && <Button block icon='phone' label={t(store.labelKey)} onPress={() => callNumber(store.phone)} />}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: space[2] }
})

export default CallUs
