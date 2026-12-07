import { useNavigation } from '@react-navigation/native'
import React, { useCallback, useContext } from 'react'
import { Alert, Pressable, View } from 'react-native'
import ConfigurationContext from '../../../context/Configuration'
import { useTranslation } from 'react-i18next'
import { addFavouriteRestaurant } from '../../../apollo/mutations'
import UserContext from '../../../context/User'
import { useApolloClient, useMutation } from '@apollo/client'
import gql from 'graphql-tag'
import { profile, FavouriteRestaurant } from '../../../apollo/queries'
import { FlashMessage } from '../../../ui/FlashMessage/FlashMessage'
import { storeSearch } from '../../../utils/recentSearch'
import { useCachedMediaUri } from '../../../utils/mediaCache'
import { resolveRestaurantImage } from '../../../utils/resolveImageUrl'
import { RESTAURANT } from '../../../ui/hooks/useRestaurant'
import { Card, DText, formatPrice, IconButton, PhotoSlot, space, StatusPill } from '../../../ui/dastras'
import { RESTAURANT_CARD_WIDTH } from './styles'

const ADD_FAVOURITE = gql`
  ${addFavouriteRestaurant}
`
const PROFILE = gql`
  ${profile}
`
const FAVOURITERESTAURANTS = gql`
  ${FavouriteRestaurant}
`

const formatRating = (value) => String(Number(value).toFixed(1)).replace('.', ',')

function NewRestaurantCard(props) {
  const { t } = useTranslation()
  const configuration = useContext(ConfigurationContext)
  const client = useApolloClient()
  const navigation = useNavigation()

  const { profile } = useContext(UserContext)
  const heart = profile ? profile.favourite.includes(props?._id) : false
  const [mutate, { loading: loadingMutation }] = useMutation(ADD_FAVOURITE, {
    onCompleted,
    refetchQueries: [PROFILE, FAVOURITERESTAURANTS]
  })
  const isRestaurantOpen = props?.isOpen
  const isAvailable = props?.isAvailable
  const categoryLabel = props?.categories
    ? props.categories
      .map((category) => category?.title)
      .filter(Boolean)
      .join(' • ')
    : props?.tags?.join(' • ')

  const isRestaurantClosed = !isRestaurantOpen || !isAvailable
  const imageUri = useCachedMediaUri(resolveRestaurantImage(props), 'image')
  const restaurantId = props?._id
  const rating = Number(props?.reviewAverage)

  const prefetchRestaurant = useCallback(() => {
    if (!restaurantId) return
    client.query({
      query: RESTAURANT,
      variables: { id: restaurantId },
      fetchPolicy: 'cache-first'
    }).catch(() => {})
  }, [client, restaurantId])

  function onCompleted() {
    FlashMessage({ message: t('favouritelistUpdated') })
  }

  const handleAddToFavorites = () => {
    if (!loadingMutation && profile) {
      mutate({ variables: { id: props?._id } })
    } else if (!profile) {
      FlashMessage({ message: t('loginRequired') })
      navigation.navigate('Profile')
    }
  }

  const openRestaurant = () => {
    if (props?.shopType === 'grocery') {
      navigation.navigate('NewRestaurantDetailDesign', { ...props })
    } else {
      navigation.navigate('Restaurant', { ...props })
    }
  }

  const handleRestaurantClick = () => {
    if (isRestaurantClosed) {
      Alert.alert(
        '',
        t('restaurantClosed'),
        [
          { text: t('close'), onPress: () => {}, style: 'cancel' },
          { text: t('seeMenu'), onPress: openRestaurant }
        ],
        { cancelable: true }
      )
    } else {
      openRestaurant()
    }
    if (props?.isSearch) {
      storeSearch(props?.isSearch)
    }
  }

  const fee = props?.freeDelivery || Number(configuration.deliveryRate) === 0
    ? t('dsDeliveryFree')
    : formatPrice(Number(configuration.deliveryRate))
  const meta = [
    rating > 0 ? formatRating(rating) : null,
    props?.deliveryTime ? `${props.deliveryTime} ${t('min')}` : null,
    fee
  ].filter(Boolean).join(' · ')

  const widthStyle = props?.fullWidth
    ? { width: '100%' }
    : props?.cardWidth
      ? { width: props.cardWidth }
      : { width: RESTAURANT_CARD_WIDTH, marginRight: space[3] }

  return (
    <View style={[widthStyle, { marginBottom: space[2] }]}>
      <Pressable accessibilityRole='button' accessibilityLabel={props?.name} onPressIn={prefetchRestaurant} onPress={handleRestaurantClick}>
        <Card padded={false} style={isRestaurantClosed ? { opacity: 0.7 } : null}>
          <View style={{ padding: space[2] }}>
            <PhotoSlot uri={imageUri} ratio={4 / 3} icon='bowl' />
            {rating > 0 ? (
              <View style={{ position: 'absolute', left: space[3], bottom: space[3] }}>
                <StatusPill tone='glass' icon='star' label={formatRating(rating)} />
              </View>
            ) : null}
          </View>
          <View style={{ paddingHorizontal: space[3], paddingBottom: space[3], paddingTop: space[1], gap: 2 }}>
            <DText variant='bodyStrong' numberOfLines={1}>{props?.name}</DText>
            {categoryLabel ? <DText variant='caption' color='inkMuted' numberOfLines={1}>{categoryLabel}</DText> : null}
            <DText variant='caption' color={isRestaurantClosed ? 'danger' : 'inkMuted'} numberOfLines={1}>
              {isRestaurantClosed ? t('dsClosed') : meta}
            </DText>
          </View>
        </Card>
      </Pressable>
      <View style={{ position: 'absolute', top: space[3], right: space[3] }}>
        <IconButton
          icon='heart'
          size='sm'
          variant={heart ? 'blue' : 'glass'}
          label={t('dsFavourite')}
          disabled={loadingMutation}
          onPress={handleAddToFavorites}
        />
      </View>
    </View>
  )
}

export default React.memo(NewRestaurantCard)
