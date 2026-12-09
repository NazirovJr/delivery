import React, { forwardRef, useEffect, useRef, useState } from 'react'
import { Dimensions, Platform, StyleSheet, TextInput, View } from 'react-native'
import { Modalize } from 'react-native-modalize'
import { Button, DText, Icon, IconButton, Press, radius, space, type, useDastras } from '../../ui/dastras'
import { order } from '../../apollo/queries'
import gql from 'graphql-tag'
import { useApolloClient, useMutation } from '@apollo/client'
import { reviewOrder } from '../../apollo/mutations'
import { useTranslation } from 'react-i18next'
import CachedImage from '../CachedImage'
import { logger } from '@dastras/core'

const SCREEN_HEIGHT = Dimensions.get('screen').height
const BASE_MODAL_HEIGHT = Math.min(Math.floor(SCREEN_HEIGHT * 0.38), 320)
const EXPANDED_MODAL_HEIGHT = Math.min(Math.floor(SCREEN_HEIGHT * 0.72), 560)
const SNAP_HEIGHT = EXPANDED_MODAL_HEIGHT

const ORDER = gql`${order}`
const REVIEWORDER = gql`
  ${reviewOrder}
`

function Review({ onOverlayPress, onClosed, onSubmitted, orderId, rating }, ref) {
  const { t } = useTranslation()
  const { c } = useDastras()

  const ratingRef = useRef()
  const contentRef = useRef(null)
  const [description, setDescription] = useState('')
  const [selectedRating, setSelectedRating] = useState(rating || 0)
  const [mutate] = useMutation(REVIEWORDER, { variables: { order: orderId, description, rating: ratingRef.current }, onCompleted, onError })

  function onCompleted() {
    setDescription('')
    ref?.current?.close()
    onSubmitted?.()
  }
  function onError(error) {
    logger.error('Review: request failed', error)
  }
  const client = useApolloClient()
  const [loading, setLoading] = useState(false)
  const [order, setOrder] = useState()
  const isFeedbackVisible = selectedRating > 0
  const onSelectRating = (nextRating) => {
    ratingRef.current = nextRating
    setSelectedRating(nextRating)
  }

  useEffect(() => {
    const nextRating = rating || 0
    ratingRef.current = nextRating
    setSelectedRating(nextRating)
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

  const onSubmit = async() => {
    if (loading) return
    setLoading(true)

    try {
      await mutate({
        variables: { order: orderId, description, rating: ratingRef.current }
      })
    } catch (error) {
      logger.error('Error submitting review', error)
    } finally {
      setLoading(false)
    }
  }
  return (
    <Modalize
      snapPoint={SNAP_HEIGHT}
      modalHeight={isFeedbackVisible ? EXPANDED_MODAL_HEIGHT : BASE_MODAL_HEIGHT}
      handlePosition='inside'
      ref={ref}
      contentRef={contentRef}
      withHandle={false}
      adjustToContentHeight={false}
      avoidKeyboardLikeIOS
      keyboardAvoidingBehavior={Platform.OS === 'ios' ? 'padding' : 'height'}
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
          <IconButton icon='close' variant='ghost' label={t('dsBack')} onPress={onCompleted} />
        </View>

        <View style={ds.summary}>
          <View style={ds.summaryText}>
            {order?.items?.slice(0, 2).map((item, index) => (
              <DText key={`${item.food}-${index}`} variant='bodyStrong' numberOfLines={1}>{item.title}</DText>
            ))}
            {order?.deliveredAt && (
              <DText variant='caption' color='inkMuted' numberOfLines={1}>{new Date(order?.deliveredAt).toString()}</DText>
            )}
          </View>
          <CachedImage
            source={order?.restaurant?.image ? { uri: order?.restaurant?.image } : require('../../assets/images/food_placeholder.png')}
            style={ds.image}
          />
        </View>

        <StarRating numberOfStars={5} onSelect={onSelectRating} selectedRating={selectedRating} />

        {isFeedbackVisible && (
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
              onFocus={() => {
                ref?.current?.open('top')
                requestAnimationFrame(() => {
                  contentRef.current?.scrollToEnd({ animated: true })
                })
              }}
              style={[ds.input, { color: c.ink, backgroundColor: c.surfaceSunken, borderColor: c.line }]}
            />
            <Button variant='primary' size='lg' block label={t('submit')} loading={loading} disabled={loading} onPress={onSubmit} />
          </View>
        )}
      </View>
    </Modalize>
  )
}

const StarRating = ({ numberOfStars = 5, onSelect, selectedRating = 0 }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const stars = Array.from({ length: numberOfStars }, (_, index) => index + 1)
  return (
    <View style={ds.stars}>
      {stars.map(index => {
        const on = index <= selectedRating
        return (
          <Press
            key={`star-${index}`}
            accessibilityRole='button'
            accessibilityLabel={`${t('dsRate')} ${index}`}
            onPress={() => onSelect(index)}
            style={[ds.star, { backgroundColor: on ? c.saffron : c.surfaceSunken }]}
          >
            <Icon name='star' size={26} strokeWidth={2} color={on ? c.onSaffron : c.inkMuted} />
          </Press>
        )
      })}
    </View>
  )
}

const ds = StyleSheet.create({
  container: { paddingHorizontal: space[4], paddingTop: space[6], paddingBottom: space[6], gap: space[4], flexGrow: 1 },
  content: { flexGrow: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  summaryText: { flex: 1, minWidth: 0, gap: 2 },
  image: { height: 64, width: 82, borderRadius: radius.sm },
  stars: { flexDirection: 'row', justifyContent: 'space-between', gap: space[2] },
  star: { flex: 1, height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  feedback: { gap: space[3] },
  input: { minHeight: 96, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[3], ...type.body }
})

export default forwardRef(Review)
