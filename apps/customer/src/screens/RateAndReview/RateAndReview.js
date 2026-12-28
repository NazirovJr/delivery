import React, { useState, useLayoutEffect, useEffect } from 'react'
import { View, TextInput, KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import gql from 'graphql-tag'
import { reviewOrder } from '../../apollo/mutations'
import { useMutation } from '@apollo/client'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { errorText } from '../../utils/errorText'
import analytics from '../../utils/analytics'
import navigationService from '../../routes/navigationService'
import { useTranslation } from 'react-i18next'
import { resolveRestaurantImage } from '../../utils/resolveImageUrl'

import useScrollToError from '../../ui/hooks/useScrollToError'
import { FieldError } from '../../components/Checkout/FieldError'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { AppBar, Button, DText, Icon, PhotoSlot, Press, radius, space, useDastras } from '../../ui/dastras'
import { logger } from '@dastras/core'

// constants
const REVIEWORDER = gql`
  ${reviewOrder}
`

function RateAndReview(props) {
  const Analytics = analytics()

  const { t } = useTranslation()
  const { c, scheme } = useDastras()
  const [id] = useState(props?.route.params._id ?? null)
  const restaurant = props?.route.params.restaurant
  const [rating, setRating] = useState(0)
  const [description, setDescription] = useState('')
  const [tried, setTried] = useState(false)
  const { scrollRef, mark, scrollToError } = useScrollToError()

  const [mutate, { loading: loadingMutation }] = useMutation(REVIEWORDER, {
    onError,
    onCompleted
  })
  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])
  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_RATEANDREVIEW)
    }
    Track()
  }, [])

  function onSubmit() {
    if (rating > 0 && rating < 6) {
      mutate({
        variables: {
          order: id,
          rating: rating,
          description: description
        }
      })
    } else {
      setTried(true)
      scrollToError('rating')
    }
  }

  function onCompleted(data) {
    props?.navigation.goBack()
  }

  function onError(error) {
    logger.error('RateAndReview: request failed', error)
    FlashMessage({ message: errorText(error, t) })
  }

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[]} />
  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar backgroundColor={c.surface} barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar title={t('RateYourOrder')} subtitle={restaurant?.name} onBack={() => navigationService.goBack()} backLabel={t('dsBack')} />
      <KeyboardAvoidingView behavior='padding' style={{ flex: 1 }}>
        <ScrollView ref={scrollRef} contentContainerStyle={ds.body} keyboardShouldPersistTaps='handled' showsVerticalScrollIndicator={false}>
          <PhotoSlot uri={resolveRestaurantImage(restaurant) || null} ratio={16 / 9} tone='blue' icon='bowl' iconSize={48} />
          <View style={{ gap: space[1] }}>
            <DText variant='h2'>{t('howWasMeal')}</DText>
            <DText variant='body' color='inkMuted'>{t('howWasMealP')}</DText>
          </View>
          <View style={{ gap: space[2] }} onLayout={mark('rating')}>
          <View style={ds.stars}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Press
                key={n}
                accessibilityRole='button'
                accessibilityLabel={t('dsStarsOf', { count: n })}
                accessibilityState={{ selected: n === rating }}
                hitSlop={4}
                onPress={() => setRating(n)}
              >
                <Icon name='star' size={44} strokeWidth={1.6} color={n <= rating ? c.saffron : c.line} />
              </Press>
            ))}
          </View>
          <FieldError message={tried && !rating ? t('dsRateFirst') : ''} />
          </View>
          <DText variant='h3'>{t('yourExperience')}</DText>
          <View style={[ds.field, { backgroundColor: c.surfaceRaised, borderColor: c.line }]}>
            <TextInput
              style={[ds.input, { color: c.ink }]}
              placeholder={t('reviewPlaceholder')}
              placeholderTextColor={c.inkMuted}
              value={description}
              onChangeText={setDescription}
              multiline
              maxLength={144}
              textAlignVertical='top'
              accessibilityLabel={t('yourExperience')}
            />
          </View>
        </ScrollView>
        <View style={ds.footer}>
          <Button variant='primary' size='lg' block label={t('submit')} loading={loadingMutation} disabled={loadingMutation} onPress={onSubmit} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], paddingTop: space[2], gap: space[4] },
  stars: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: space[2], paddingVertical: 2 },
  field: { minHeight: 120, borderWidth: 1, borderRadius: radius.md, padding: space[3] },
  input: { fontFamily: 'Onest-Regular', fontSize: 15, lineHeight: 22, minHeight: 96, paddingVertical: 0 },
  footer: { padding: space[4] }
})

export default RateAndReview
