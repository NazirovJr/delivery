import React, { useEffect } from 'react'
import { View, StatusBar, Linking, ScrollView, StyleSheet } from 'react-native'
import MapView, { PROVIDER_DEFAULT } from 'react-native-maps'
import { mapsAvailable } from '@dastras/core'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import CustomMarker from '../../assets/SVG/restaurant-marker'
import analytics from '../../utils/analytics'
import FavoriteButton from '../../components/FavButton/FavouriteButton'
import { customMapStyle } from '../../utils/customMapStyles'
import { resolveRestaurantImage } from '../../utils/resolveImageUrl'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { AppBar, Button, Card, DText, PhotoSlot, SectionHead, StatusPill, formatPrice, radius, space, useDastras } from '../../ui/dastras'

const formatTimes = (times) => times.map((tm) => `${tm.startTime[0]}:${tm.startTime[1]} - ${tm.endTime[0]}:${tm.endTime[1]}`).join(', ')

function About(props) {
  const Analytics = analytics()
  const { t } = useTranslation()
  const { c, scheme } = useDastras()
  const { restaurantObject } = props.route.params
  const { isConnected: connect } = useNetworkStatus()

  const isPreview = restaurantObject.__typename === 'RestaurantPreview'
  const name = isPreview ? restaurantObject.name : restaurantObject?.restaurantName
  const phone = restaurantObject.phone
  const websiteUrl = restaurantObject.restaurantUrl
  const region = {
    latitude: Number(restaurantObject.latitude) || 0,
    longitude: Number(restaurantObject.longitude) || 0,
    latitudeDelta: 0.5,
    longitudeDelta: 0.4
  }
  const openingTimes = restaurantObject.openingTimes ?? []
  const currentDayShort = new Date().toLocaleString('en-US', { weekday: 'short' }).toUpperCase()
  const todayOpeningTimes = openingTimes.find((opening) => opening.day === currentDayShort)
  const image = resolveRestaurantImage(restaurantObject)

  useEffect(() => {
    async function Track() {
      await Analytics.track(Analytics.events.NAVIGATE_TO_ABOUT)
    }
    Track()
  }, [])

  if (!connect) return <ErrorView refetchFunctions={[]} />

  const row = (label, value, last) => (
    <View style={[ds.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.line }]}>
      <DText variant='body' color='inkMuted'>{label}</DText>
      {value}
    </View>
  )

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar backgroundColor={c.surface} barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar
        title={name ?? ''}
        onBack={() => props.navigation.goBack()}
        backLabel={t('dsBack')}
        actions={<FavoriteButton restaurantId={restaurantObject._id} />}
      />
      <ScrollView contentContainerStyle={ds.body} showsVerticalScrollIndicator={false}>
        <PhotoSlot uri={image || null} ratio={16 / 9} tone='blue' icon='bowl' iconSize={48} style={{ borderRadius: radius.md }} />

        {todayOpeningTimes && (
          <View style={ds.pills}>
            <StatusPill
              tone={restaurantObject?.IsOpen ? 'blue' : 'danger'}
              icon='clock'
              label={`${t('dsToday')}: ${todayOpeningTimes.times?.length < 1 ? t('ClosedAllDay') : formatTimes(todayOpeningTimes.times)}`}
            />
          </View>
        )}
        <DText variant='body' color='inkMuted'>{t('preservationText')}</DText>

        <SectionHead title={t('location')} />
        <Card padded={false} style={{ overflow: 'hidden' }}>
          {mapsAvailable() && <View style={ds.map}>
            <MapView style={{ flex: 1 }} scrollEnabled={false} zoomEnabled={false} zoomControlEnabled={false} rotateEnabled={false} cacheEnabled={false} initialRegion={region} customMapStyle={customMapStyle} provider={PROVIDER_DEFAULT} />
            <View style={ds.marker} pointerEvents='none'>
              <CustomMarker width={80} height={80} transform={[{ translateY: -20 }]} translateY={-20} />
            </View>
          </View>}
          <DText variant='body' style={{ padding: space[4] }}>{restaurantObject.address}</DText>
        </Card>

        <SectionHead title={t('openingHours')} />
        <Card>
          {openingTimes.map((v, index) => (
            <React.Fragment key={index}>
              {row(
                t(v.day),
                <DText variant='bodyStrong' style={ds.value}>{v?.times?.length < 1 ? t('ClosedAllDay') : formatTimes(v.times)}</DText>,
                index === openingTimes.length - 1
              )}
            </React.Fragment>
          ))}
        </Card>

        <SectionHead title={t('deliveryInformation')} />
        <Card>
          {row(t('minimumOrder'), <DText variant='bodyStrong'>{formatPrice(isPreview ? restaurantObject.minimumOrder : restaurantObject.restaurantMinOrder)}</DText>)}
          {row(t('delivery'), <DText variant='bodyStrong'>{`${restaurantObject.deliveryTime} ${t('dsMin')}`}</DText>)}
          {row(t('salesTax'), <DText variant='bodyStrong'>{formatPrice(isPreview ? restaurantObject.tax : restaurantObject.restaurantTax)}</DText>, true)}
        </Card>

        <SectionHead title={t('contact')} />
        <DText variant='body' color='inkMuted'>{t('restrictionsInstructions')}</DText>
        <Card>
          {row(
            t('restaurant'),
            phone
              ? <Button variant='ghost' size='sm' label={phone} onPress={() => Linking.openURL(`tel:${phone}`)} />
              : <DText variant='bodyStrong' color='inkMuted'>{t('none')}</DText>
          )}
          {row(
            t('website'),
            websiteUrl
              ? <Button variant='ghost' size='sm' label={t('viewWebsite')} onPress={() => Linking.openURL(websiteUrl)} />
              : <DText variant='bodyStrong' color='inkMuted'>{t('none')}</DText>,
            true
          )}
        </Card>
      </ScrollView>
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], paddingTop: space[2], gap: space[4], paddingBottom: space[8] },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  map: { height: 200 },
  marker: { position: 'absolute', top: '50%', left: '50%', width: 50, height: 50, marginLeft: -25, marginTop: -25 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3], minHeight: 44 },
  value: { flexShrink: 1, textAlign: 'right' }
})

export default About
