import React from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'

import { useAppMode } from '../../mode/AppModeContext'
import { APP_MODES } from '../../mode/constants'
import { DText, Icon, Press, Spinner, radius, space, useDastras } from '../../ui/dastras'

const VendorModeToggle = ({ hasActiveOrder = false, hasCartItems = false }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const {
    mode,
    isModeSwitchBlocked,
    isSwitchingMode,
    singleVendorAvailable,
    switchMode
  } = useAppMode()
  const labels = {
    [APP_MODES.MULTI]: t('multiVendor', { defaultValue: 'Multi Vendor' }),
    [APP_MODES.SINGLE]: t('singleVendor', { defaultValue: 'Single Vendor' })
  }
  const icons = {
    [APP_MODES.MULTI]: 'basket',
    [APP_MODES.SINGLE]: 'bag'
  }

  const requestSwitch = nextMode => {
    if (nextMode === mode || isSwitchingMode) return
    if (isModeSwitchBlocked) {
      Alert.alert(
        'Please wait',
        'You cannot switch services while a payment or order request is in progress.'
      )
      return
    }

    const performSwitch = () => {
      switchMode(nextMode).catch(() => {})
    }

    if (hasActiveOrder || hasCartItems) {
      Alert.alert(
        'Switch delivery mode?',
        'Your cart and active orders will remain on the current service. Switch back to continue tracking or checkout.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Switch', onPress: performSwitch }
        ]
      )
      return
    }

    performSwitch()
  }

  return (
    <View style={[ds.track, { backgroundColor: c.surfaceSunken, borderColor: c.line }]} accessibilityRole='radiogroup'>
      {Object.values(APP_MODES)
        .filter(itemMode =>
          itemMode !== APP_MODES.SINGLE || singleVendorAvailable
        )
        .map(itemMode => {
          const selected = itemMode === mode
          const fg = selected ? c.onSaffron : c.inkMuted
          return (
            <Press
              accessibilityRole='radio'
              accessibilityState={{ checked: selected, disabled: isSwitchingMode || isModeSwitchBlocked }}
              disabled={isSwitchingMode || isModeSwitchBlocked}
              key={itemMode}
              onPress={() => requestSwitch(itemMode)}
              style={[ds.segment, selected && { backgroundColor: c.saffron }]}
            >
              <Icon name={icons[itemMode]} size={18} color={fg} />
              <DText variant='bodyStrong' style={{ color: fg }}>{labels[itemMode]}</DText>
            </Press>
          )
        })}
      {isSwitchingMode
        ? (
          <View style={[ds.loader, { backgroundColor: c.surfaceSunken }]}>
            <Spinner size='small' />
          </View>
          )
        : null}
    </View>
  )
}

const ds = StyleSheet.create({
  track: { flexDirection: 'row', alignSelf: 'stretch', padding: 3, margin: space[2], borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  segment: { flex: 1, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], borderRadius: radius.sm },
  loader: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, opacity: 0.8 }
})

export default VendorModeToggle
