import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps'
import { View, FlatList, StatusBar, StyleSheet } from 'react-native'
import { useNavigation, useRoute } from '@react-navigation/native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { mapsAvailable } from '@dastras/core'
import MapFallback from '../../components/MapFallback/MapFallback'
import ConfigurationContext from '../../context/Configuration'
import CachedImage from '../../components/CachedImage'
import { Card, DText, Icon, IconButton, radius, space, useDastras } from '../../ui/dastras'

// Track view changes only until the image loads, then freeze the marker.
// (Prevents Android from constantly re-snapshotting markers, while still showing the image.)
function RestaurantMarker({ coord, image, onPress }) {
  const { c } = useDastras()
  const [tracks, setTracks] = useState(true)
  return (
    <Marker coordinate={coord} tracksViewChanges={tracks} onPress={onPress}>
      <View style={[ds.markerPin, { backgroundColor: c.blue }]}>
        <CachedImage
          source={{ uri: image }}
          style={ds.markerImage}
          resizeMode='cover'
          // Keep re-snapshotting briefly after load so Android captures the painted image.
          onLoadEnd={() => setTimeout(() => setTracks(false), 800)}
        />
      </View>
    </Marker>
  )
}

export default function MapSection() {
  const { t, i18n } = useTranslation()
  const { c, scheme } = useDastras()
  const mapRef = useRef()
  const isRTL = i18n.dir() === 'rtl'
  const route = useRoute()
  const navigation = useNavigation()
  const location = route?.params?.location
  const restaurants = route?.params?.restaurants
  const [visibleMarkerIndex, setVisibleMarkerIndex] = useState(0)
  const configuration = useContext(ConfigurationContext)
  const insets = useSafeAreaInsets()

  useLayoutEffect(() => {
    navigation.setOptions({
      headerShown: false
    })
  }, [navigation])

  const handleMarkerAnimate = (coord) => {
    mapRef.current?.animateToRegion({
      ...coord,
      latitudeDelta: 0.0922,
      longitudeDelta: 0.0421
    })
  }

  const onViewableItemsChanged = ({ viewableItems }) => {
    if (viewableItems.length > 0) {
      setVisibleMarkerIndex(viewableItems[0].index)
    }
  }

  useEffect(() => {
    if (!restaurants?.length || !restaurants || !visibleMarkerIndex) return
    const rest = restaurants[visibleMarkerIndex]
    const coord = {
      latitude: parseFloat(rest.location.coordinates[1]),
      longitude: parseFloat(rest.location.coordinates[0])
    }
    handleMarkerAnimate(coord)
  }, [visibleMarkerIndex])

  const openRestaurant = (rest) => {
    if (rest.shopType === 'grocery' || rest.shopType === 'store') {
      navigation.navigate('NewRestaurantDetailDesign', { ...rest })
    } else {
      navigation.navigate('Restaurant', { ...rest })
    }
  }

  return (
    <View style={[ds.root, { backgroundColor: c.surface }]}>
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      {!mapsAvailable() ? <MapFallback message={t('mapUnavailableBrowse')} /> : (
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_DEFAULT}
        userInterfaceStyle={scheme === 'dark' ? 'dark' : 'light'}
        showsUserLocation
        zoomEnabled={true}
        zoomControlEnabled={true}
        rotateEnabled={false}
        initialRegion={{
          latitude: restaurants?.length
            ? parseFloat(restaurants[0].location?.coordinates[1])
            : location.latitude,
          longitude: restaurants?.length
            ? parseFloat(restaurants[0].location?.coordinates[0])
            : location.longitude,
          latitudeDelta: 0.0922,
          longitudeDelta: 0.0421
        }}
      >
        <Marker coordinate={location} title={t('dsCurrentAddress')} tracksViewChanges={false}>
          <Icon name='pin' size={32} color={c.blue} />
        </Marker>
        {restaurants &&
          restaurants?.map((rest, index) => {
            const coord = {
              latitude: parseFloat(rest.location.coordinates[1]),
              longitude: parseFloat(rest.location.coordinates[0])
            }
            return <RestaurantMarker key={index} coord={coord} image={rest?.image} onPress={() => openRestaurant(rest)} />
          })}
      </MapView>
      )}
      <View style={[ds.restContainer, { bottom: insets.bottom + space[6] }]}>
        <FlatList
          data={restaurants}
          renderItem={({ item }) => (
            <Card style={ds.restCard} onPress={() => openRestaurant(item)}>
              <CachedImage resizeMode='cover' source={{ uri: item?.image }} style={ds.restImg} />
              <View style={ds.restContent}>
                <DText variant='h3' numberOfLines={2}>{item.name}</DText>
                <DText variant='caption' color='inkMuted' numberOfLines={2}>{item?.tags?.slice(0, 2)?.join(', ')}</DText>
                <View style={ds.restInfo}>
                  <View style={ds.info}>
                    <Icon name='scooter' size={16} color={c.inkMuted} />
                    <DText variant='label' numberOfLines={1}>{configuration.currencySymbol} {configuration.deliveryRate}</DText>
                  </View>
                  <View style={ds.info}>
                    <Icon name='clock' size={16} color={c.inkMuted} />
                    <DText variant='label' numberOfLines={1}>{item.deliveryTime} {t('dsMin')}</DText>
                  </View>
                  <View style={ds.info}>
                    <Icon name='star' size={16} color={c.saffron} />
                    <DText variant='label'>{item.reviewAverage}</DText>
                  </View>
                </View>
              </View>
            </Card>
          )}
          keyExtractor={(item) => item?._id}
          contentContainerStyle={ds.list}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          horizontal={true}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          inverted={isRTL}
        />
      </View>
      <IconButton
        icon='chevron-left'
        label={t('dsBack')}
        onPress={() => navigation.goBack()}
        style={[ds.back, { top: insets.top + space[2] }]}
      />
    </View>
  )
}

const ds = StyleSheet.create({
  root: { flex: 1 },
  markerPin: { height: 44, width: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  markerImage: { height: 38, width: 38, borderRadius: radius.pill, overflow: 'hidden' },
  restContainer: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 9999 },
  list: { flexGrow: 1, gap: space[4], marginHorizontal: space[4], paddingRight: 50 },
  restCard: { flexDirection: 'row', alignItems: 'center', width: 310, gap: space[4] },
  restContent: { flex: 1, minWidth: 0, gap: 3 },
  restImg: { height: 64, width: 64, borderRadius: radius.sm, overflow: 'hidden' },
  restInfo: { flexDirection: 'row', alignItems: 'center', gap: space[3], flexWrap: 'wrap' },
  info: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  back: { position: 'absolute', left: space[4] }
})
