import React, { forwardRef, useEffect, useRef, useState } from 'react'
import { Dimensions, Platform, StyleSheet, TextInput, View } from 'react-native'
import { Modalize } from 'react-native-modalize'
import { Button, DText, IconButton, radius, space, type, useDastras } from '../../ui/dastras'
import { order } from '../../apollo/queries'
import gql from 'graphql-tag'
import { useApolloClient, useMutation } from '@apollo/client'
import { reviewOrder, rateOrder } from '../../apollo/mutations'
import StarRating from '../StarRating/StarRating'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { errorText } from '../../utils/errorText'
import { isErrand } from '../../utils/errand'
import { useTranslation } from 'react-i18next'
import CachedImage from '../CachedImage'
import { fmtDateTime, logger } from '@dastras/core'

const SCREEN_HEIGHT = Dimensions.get('screen').height
const BASE_MODAL_HEIGHT = Math.min(Math.floor(SCREEN_HEIGHT * 0.38), 320)
const EXPANDED_MODAL_HEIGHT = Math.min(Math.floor(SCREEN_HEIGHT * 0.72), 560)
const SNAP_HEIGHT = EXPANDED_MODAL_HEIGHT

const ORDER = gql`${order}`
const REVIEWORDER = gql`
  ${reviewOrder}
`
const RATEORDER = gql`
  ${rateOrder}
`

function Review({ onOverlayPress, onClosed, onSubmitted, orderId, rating, reviewed = false }, ref) {
  const { t } = useTranslation()
  const { c } = useDastras()

  const ratingRef = useRef()
  const contentRef = useRef(null)
  const [description, setDescription] = useState('')
  const [selectedRating, setSelectedRating] = useState(rating || 0)
  const [courierStars, setCourierStars] = useState(0)
  const [courierComment, setCourierComment] = useState('')
  const [mutate] = useMutation(REVIEWORDER)
  const [mutateRate] = useMutation(RATEORDER)

  function onCompleted() {
    setDescription('')
    setCourierComment('')
    ref?.current?.close()
    onSubmitted?.()
  }
  const client = useApolloClient()
  const [loading, setLoading] = useState(false)
  const [order, setOrder] = useState()
  const showRestaurant = !reviewed
  const canRateRider = !!order?.rider && !!order?.canRate?.includes('RIDER')
  const riderGiven = order?.myRatings?.find((r) => r.target === 'RIDER')
  const hasCourierSection = canRateRider || !!riderGiven
  const isFeedbackVisible = (showRestaurant && selectedRating > 0) || courierStars > 0
  const onSelectRating = (nextRating) => {
    ratingRef.current = nextRating
    setSelectedRating(nextRating)
  }

  useEffect(() => {
    const nextRating = rating || 0
    ratingRef.current = nextRating
    setSelectedRating(nextRating)
    setCourierStars(0)
  }, [orderId, rating])

  useEffect(() => {
    if (!orderId) return

    let isActive = true
    client.query({
      query: ORDER,
      variables: { id: orderId },
      fetchPolicy: 'cache-first'
    }).then((result) => {
      if (isActive) setOrder(result?.data?.order)
    }).catch((error) => {
      if (isActive) logger.error('Error loading review order', error)
    })

    return () => {
      isActive = false
    }
  }, [client, orderId])

  const focusInput = () => {
    ref?.current?.open('top')
    requestAnimationFrame(() => {
      contentRef.current?.scrollToEnd({ animated: true })
    })
  }

  const onSubmit = async() => {
    if (loading) return
    setLoading(true)

    try {
      if (showRestaurant && ratingRef.current > 0) {
        await mutate({ variables: { order: orderId, description, rating: ratingRef.current } })
      }
      if (canRateRider && courierStars > 0) {
        await mutateRate({ variables: { orderId, target: 'RIDER', stars: courierStars, comment: courierComment.trim() || null } })
      }
      client.query({ query: ORDER, variables: { id: orderId }, fetchPolicy: 'network-only' }).catch(() => {})
      onCompleted()
    } catch (error) {
      logger.error('Error submitting review', error)
      FlashMessage({ message: errorText(error, t) })
    } finally {
      setLoading(false)
    }
  }
  return (
    <Modalize
      snapPoint={SNAP_HEIGHT}
      modalHeight={isFeedbackVisible || hasCourierSection ? EXPANDED_MODAL_HEIGHT : BASE_MODAL_HEIGHT}
      handlePosition='inside'
      ref={ref}
      contentRef={contentRef}
      withHandle={false}
      adjustToContentHeight={false}
      avoidKeyboardLikeIOS={Platform.OS === 'ios'}
      keyboardAvoidingBehavior='padding'
      scrollViewProps={{
        keyboardShouldPersistTaps: 'handled',
        showsVerticalScrollIndicator: false,
        contentContainerStyle: ds.content
      }}
      modalStyle={{ backgroundColor: c.surfaceRaised, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl }}
      onOverlayPress={onOverlayPress}
      onClosed={onClosed}
    >
      <View style={ds.container}>
        <View style={ds.head}>
          <DText variant='h2' style={{ flex: 1 }}>{t('howWasOrder')}</DText>
          <IconButton icon='close' variant='ghost' label={t('dsClose')} onPress={onCompleted} />
        </View>

        <View style={ds.summary}>
          <View style={ds.summaryText}>
            {isErrand(order) && <DText variant='bodyStrong' numberOfLines={2}>{order.errandDetails}</DText>}
            {order?.items?.slice(0, 2).map((item, index) => (
              <DText key={`${item.food}-${index}`} variant='bodyStrong' numberOfLines={2}>{item.title}</DText>
            ))}
            {order?.deliveredAt && (
              <DText variant='caption' color='inkMuted' numberOfLines={1}>{fmtDateTime(order?.deliveredAt)}</DText>
            )}
          </View>
          <CachedImage
            source={order?.restaurant?.image ? { uri: order?.restaurant?.image } : require('../../assets/images/food_placeholder.png')}
            style={ds.image}
          />
        </View>

        {showRestaurant && (
          <>
            <DText variant='h3'>{t('rtRateOrder')}{order?.restaurant?.name && !isErrand(order) ? `: ${order.restaurant.name}` : ''}</DText>
            <StarRating onChange={onSelectRating} value={selectedRating} />
            {selectedRating > 0 && (
              <View style={ds.feedback}>
                <DText variant='h3'>{t('tellAboutExp')} {order?.restaurant?.name}</DText>
                <TextInput
                  placeholder={t('typeHere')}
                  placeholderTextColor={c.inkMuted}
                  value={description}
                  onChangeText={(text) => setDescription(text)}
                  multiline
                  textAlignVertical='top'
                  scrollEnabled
                  onFocus={focusInput}
                  style={[ds.input, { color: c.ink, backgroundColor: c.surfaceSunken, borderColor: c.line }]}
                />
              </View>
            )}
          </>
        )}

        {hasCourierSection && (
          <View style={ds.feedback}>
            <DText variant='h3'>{t('rtRateCourier')}{order?.rider?.name ? `: ${order.rider.name}` : ''}</DText>
            {riderGiven
              ? (
              <>
                <StarRating readOnly value={riderGiven.stars} />
                <DText variant='caption' color='inkMuted'>{t('rtAlreadyRated', { stars: riderGiven.stars })}</DText>
              </>
                )
              : (
              <>
                <StarRating onChange={setCourierStars} value={courierStars} />
                {courierStars > 0 && (
                  <TextInput
                    placeholder={t('rtCourierComment')}
                    placeholderTextColor={c.inkMuted}
                    value={courierComment}
                    onChangeText={setCourierComment}
                    multiline
                    maxLength={500}
                    textAlignVertical='top'
                    scrollEnabled
                    onFocus={focusInput}
                    style={[ds.input, { color: c.ink, backgroundColor: c.surfaceSunken, borderColor: c.line }]}
                  />
                )}
              </>
                )}
          </View>
        )}

        {isFeedbackVisible && (
          <Button variant='primary' size='lg' block label={t('submit')} loading={loading} disabled={loading} onPress={onSubmit} />
        )}
      </View>
    </Modalize>
  )
}

const ds = StyleSheet.create({
  container: { paddingHorizontal: space[4], paddingTop: space[6], paddingBottom: space[6], gap: space[4], flexGrow: 1 },
  content: { flexGrow: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  summaryText: { flex: 1, minWidth: 0, gap: 2 },
  image: { height: 64, width: 82, borderRadius: radius.sm },
  feedback: { gap: space[3] },
  input: { minHeight: 96, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[3], ...type.body }
})

export default forwardRef(Review)
