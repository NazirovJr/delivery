import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Button, DText, OptionRow, radius, space, useDastras } from '../../ui/dastras'
import { FieldError } from './FieldError'
import { PickupPlace } from './PickupPlace'

// «Куда»: the chosen address with its landmark, or where to collect the order
export const WhereSection = ({ isPickup, onTogglePickup, canPickup, location, restaurant, readyWhen, onChangeAddress, onAddLandmark, hasVoice, error }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const address = location?.deliveryAddress === 'Current Location' ? t('currentLocation') : location?.deliveryAddress
  const landmark = location?.details?.trim() || (hasVoice && t('voiceSaid'))

  return (
    <View style={ds.block}>
      <DText variant='h3'>{t(isPickup ? 'dsPickupWhere' : 'dsWhere')}</DText>
      {isPickup
        ? <PickupPlace restaurant={restaurant} readyWhen={readyWhen} />
        : (
          <View style={[ds.card, { backgroundColor: c.surfaceRaised, borderColor: error ? c.danger : c.line }]}>
            <DText variant='h2'>{address || t('dsChooseAddress')}</DText>
            {!!address && (
              <>
                <DText variant='label' color='inkMuted'>{t('landmarkTitle')}</DText>
                {landmark
                  ? <DText variant='bodyStrong'>{landmark}</DText>
                  : <Button variant='quiet' size='sm' label={t('dsAddLandmark')} onPress={onAddLandmark} />}
              </>
            )}
            <Button variant='ghost' size='sm' label={t('dsChange')} onPress={onChangeAddress} />
          </View>
          )}
      <FieldError message={error} />
      {canPickup && <OptionRow icon='bag' title={t('dsPickupSelf')} multiple checked={isPickup} onPress={onTogglePickup} />}
    </View>
  )
}

const ds = StyleSheet.create({
  block: { gap: space[2] },
  card: { borderWidth: 1, borderRadius: radius.md, padding: space[4], gap: space[2] }
})
