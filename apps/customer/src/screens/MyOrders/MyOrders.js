import React, { useContext, useEffect, useRef, useState } from 'react'
import { View, StatusBar, Platform, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import ActiveOrders from '../../components/MyOrders/ActiveOrders'
import PastOrders from '../../components/MyOrders/PastOrders'
import { useFocusEffect } from '@react-navigation/native'
import Analytics from '../../utils/analytics'
import OrdersContext from '../../context/Orders'
import { useTranslation } from 'react-i18next'
import ReviewModal from '../../components/Review'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import { theme } from '../../utils/themeColors'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import OfflineNote from '../../components/OfflineNote/OfflineNote'
import { AppBar, Chip, ChipRow, space, useDastras } from '../../ui/dastras'

function MyOrders(props) {
  const reviewModalRef = useRef()
  const [reviewInfo, setReviewInfo] = useState()
  const analytics = Analytics()
  const { t, i18n } = useTranslation()
  const { activeOrders, pastOrders, loadingActiveOrders, loadingPastOrders, errorActiveOrders, errorPastOrders, reFetchOrders } = useContext(OrdersContext)
  const themeContext = useContext(ThemeContext)
  const currentTheme = { isRTL: i18n.dir() === 'rtl', ...theme[themeContext.ThemeValue] }
  const { c, scheme } = useDastras()
  const [selectedTab, setSelectedTab] = useState('current')
  const inset = useSafeAreaInsets()
  const embedded = !!props?.embeddedInModeProfileTab
  const closeReviewModal = () => {
    reviewModalRef.current?.close()
  }
  const handleReviewClosed = () => {
    setReviewInfo(null)
  }

  useEffect(() => {
    if (!reviewInfo?.order?._id) return

    // Open only after the selected order and rating have reached the modal.
    // Opening it in the same tick as setReviewInfo caused Modalize to lay out
    // first with empty content and then resize, which appeared as flickering.
    reviewModalRef.current?.open()
  }, [reviewInfo])

  useEffect(() => {
    async function Track() {
      await analytics.track(analytics.events.NAVIGATE_TO_MYORDERS)
    }
    Track()
  }, [])
  useFocusEffect(() => {
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(c.surface)
    }
    StatusBar.setBarStyle(scheme === 'dark' ? 'light-content' : 'dark-content')
  })
  useEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  const onPressReview = (order, selectedRating) => {
    setReviewInfo({ order, selectedRating })
  }

  const handleReviewSubmitted = () => {
    props?.navigation?.navigate('Discovery')
  }

  const { isConnected: connect } = useNetworkStatus()
  if (!connect && !activeOrders.length && !pastOrders.length) return <ErrorView refetchFunctions={[reFetchOrders]} />
  return (
    <>
      {/* As a tab, the wrapper already pads the top inset and there is nowhere to go back to. */}
      <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: embedded ? 0 : inset.top }}>
        <AppBar title={t('titleOrders')} onBack={embedded ? undefined : () => props?.navigation.goBack()} backLabel={t('dsBack')} />
        <OfflineNote keys={['GetUsersActiveOrders', 'GetUsersPastOrders']} />
        <ChipRow style={{ paddingHorizontal: space[4] }}>
          <Chip label={t('dsRActive')} selected={selectedTab === 'current'} onPress={() => setSelectedTab('current')} />
          <Chip label={t('dsRPast')} selected={selectedTab === 'past'} onPress={() => setSelectedTab('past')} />
        </ChipRow>
        <View style={ds.list}>
          <View pointerEvents={selectedTab === 'current' ? 'auto' : 'none'} style={selectedTab === 'current' ? ds.visible : ds.hidden}>
            <ActiveOrders navigation={props?.navigation} activeOrders={activeOrders} loading={loadingActiveOrders} error={errorActiveOrders} />
          </View>
          <View pointerEvents={selectedTab === 'past' ? 'auto' : 'none'} style={selectedTab === 'past' ? ds.visible : ds.hidden}>
            <PastOrders navigation={props?.navigation} pastOrders={pastOrders} loading={loadingPastOrders} error={errorPastOrders} onPressReview={onPressReview} />
          </View>
        </View>
        <View style={{ paddingBottom: inset.bottom }} />
      </View>
      {!!reviewInfo?.order?._id && (
        <ReviewModal
          ref={reviewModalRef}
          onOverlayPress={closeReviewModal}
          onClosed={handleReviewClosed}
          onSubmitted={handleReviewSubmitted}
          theme={currentTheme}
          orderId={reviewInfo.order._id}
          rating={reviewInfo.selectedRating ?? 0}
          reviewed={Boolean(reviewInfo.order.review)}
        />
      )}
    </>
  )
}

const ds = StyleSheet.create({
  list: { flex: 1 },
  visible: { flex: 1 },
  hidden: { ...StyleSheet.absoluteFillObject, opacity: 0 }
})

export default MyOrders
