import React, { useEffect, useRef } from 'react'
import { View } from 'react-native'
import CheckComponent from '../../components/CustomizeComponents/CheckComponent/CheckComponent'
import RadioComponent from '../../components/CustomizeComponents/RadioComponent/RadioComponent'
import { useTranslation } from 'react-i18next'
import { DText } from '../../ui/dastras'

export default function Options({ addon, onSelectOption, addonRefs, selectedAddons }) {
  const ref = useRef(null)
  const { t } = useTranslation()

  useEffect(() => {
    if (addon.error && ref.current && addon._id) {
      addonRefs.current[addon._id] = ref.current
    }
  }, [addon.error])

  const selectedAddon = selectedAddons?.find((selected) => selected._id === addon._id)
  const single = addon?.quantityMinimum === 1 && addon?.quantityMaximum === 1

  return (
    <View
      ref={ref}
      onLayout={() => addon.error}
    >
      {single
        ? (
          <RadioComponent
            options={addon?.options}
            onPress={onSelectOption.bind(this, addon)}
            selected={selectedAddon?.options?.[0]}
          />
          )
        : (
          <CheckComponent
            options={addon?.options}
            onPress={onSelectOption.bind(this, addon)}
            selected={selectedAddon?.options}
          />
          )}
      {addon.error && (
        <DText variant='caption' color='danger'>
          {t('selectOptionforAddon')}
        </DText>
      )}
    </View>
  )
}
