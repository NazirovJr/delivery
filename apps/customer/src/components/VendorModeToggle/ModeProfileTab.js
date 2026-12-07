import React, { useContext } from 'react'
import { StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

import OrdersContext from '../../context/Orders'
import UserContext from '../../context/User'
import VendorModeToggle from './VendorModeToggle'
import { useDastras } from '../../ui/dastras'
import { useAppMode } from '../../mode/AppModeContext'

const ModeProfileTab = ({
  AuthenticatedComponent,
  GuestComponent,
  hasCartItemsOverride,
  ...screenProps
}) => {
  const { c } = useDastras()
  const { cart, isLoggedIn } = useContext(UserContext)
  const { orders = [] } = useContext(OrdersContext) || {}
  const { isModeToggleEnabled } = useAppMode()
  const activeStatuses = new Set(['PENDING', 'PICKED', 'ACCEPTED', 'ASSIGNED'])
  const hasActiveOrder = orders.some(order =>
    activeStatuses.has(order?.orderStatus)
  )
  const Screen = isLoggedIn ? AuthenticatedComponent : GuestComponent

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: c.surface }]}>
      {isModeToggleEnabled
        ? (
          <View style={[styles.toggleRegion, { borderBottomColor: c.line }]}>
            <VendorModeToggle
              hasActiveOrder={hasActiveOrder}
              hasCartItems={
                hasCartItemsOverride ??
                (Array.isArray(cart) && cart.length > 0)
              }
            />
          </View>
          )
        : null}
      <View style={{ flex: 1 }}>
        <Screen {...screenProps} embeddedInModeProfileTab />
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  toggleRegion: {
    borderBottomWidth: StyleSheet.hairlineWidth
  }
})

export default ModeProfileTab
