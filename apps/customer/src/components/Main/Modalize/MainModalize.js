import React, { useCallback, useMemo } from 'react'
import { View, StyleSheet } from 'react-native'
import { Modalize } from 'react-native-modalize'
import { useTranslation } from 'react-i18next'
import { DText, Icon, Press, radius, space, useDastras } from '../../../ui/dastras'

const MainModalize = ({
  modalRef,
  isLoggedIn,
  addressIcons,
  modalHeader,
  modalFooter,
  setAddressLocation,
  profile,
  location
}) => {
  const { t } = useTranslation()
  const { c } = useDastras()

  const renderItem = useCallback(
    ({ item: address }) => {
      const IconComponent = addressIcons[address.label] || addressIcons.Other
      const isSelected =
        address?._id === location?._id &&
        ![t('currentLocation'), t('selectedLocation')].includes(location?.label)

      return (
        <Press
          accessibilityRole='radio'
          accessibilityState={{ checked: isSelected }}
          onPress={() => setAddressLocation(address)}
          style={[ds.row, { backgroundColor: c.surfaceRaised, borderColor: isSelected ? c.blue : c.line, borderWidth: isSelected ? 2 : 1 }]}
        >
          <View style={[ds.icon, { backgroundColor: c.blueSoft }]}>
            {React.createElement(IconComponent, { fill: c.blue })}
          </View>
          <View style={ds.text}>
            <DText variant='bodyStrong'>{t(address.label)}</DText>
            <DText variant='caption' color='inkMuted' numberOfLines={2}>{address?.deliveryAddress}</DText>
          </View>
          {isSelected && <Icon name='check' size={20} strokeWidth={2.4} color={c.blue} />}
        </Press>
      )
    },
    [addressIcons, c, location, setAddressLocation, t]
  )

  const flatListProps = useMemo(
    () => ({
      data: isLoggedIn && profile ? profile.addresses : [],
      ListHeaderComponent: modalHeader(),
      ListFooterComponent: modalFooter(),
      keyExtractor: (item) => item._id,
      renderItem,
      removeClippedSubviews: true,
      initialNumToRender: 6,
      maxToRenderPerBatch: 8,
      windowSize: 7
    }),
    [isLoggedIn, profile, modalHeader, modalFooter, renderItem]
  )

  return (
    <Modalize
      ref={modalRef}
      // Above the floating cart bar, whose Android elevation would otherwise draw over the sheet.
      rootStyle={ds.root}
      adjustToContentHeight
      disableScrollIfPossible={false}
      modalStyle={[ds.modal, { backgroundColor: c.surface, borderColor: c.line }]}
      overlayStyle={ds.overlay}
      handleStyle={[ds.handle, { backgroundColor: c.line }]}
      handlePosition='inside'
      modalPosition='top'
      openAnimationConfig={{ timing: { duration: 400 }, spring: { speed: 20, bounciness: 10 } }}
      closeAnimationConfig={{ timing: { duration: 400 }, spring: { speed: 20, bounciness: 10 } }}
      flatListProps={flatListProps}
    />
  )
}

const ds = StyleSheet.create({
  root: { zIndex: 1000, elevation: 24 },
  modal: { borderTopEndRadius: radius.lg, borderTopStartRadius: radius.lg, borderTopWidth: 1, zIndex: 9999999, shadowOpacity: 0, paddingTop: space[4] },
  overlay: { backgroundColor: 'rgba(14, 22, 51, 0.5)' },
  handle: { width: 36, height: 4, borderRadius: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginHorizontal: space[4], marginBottom: space[2], padding: space[3], borderRadius: radius.md },
  icon: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 }
})

export default React.memo(MainModalize)
