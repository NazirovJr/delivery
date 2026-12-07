import React from 'react'
import { View, StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Chip, ChipRow, DText, space } from '../../ui/dastras'

const AppliedFilters = ({ filters }) => {
  const { t } = useTranslation()

  const selectedFilters = Object.values(filters).flatMap((value) => value.selected)

  if (selectedFilters.length === 0) return null

  return (
    <View style={ds.container}>
      <DText variant='bodyStrong' style={ds.title}>{t('selectedFilters')}</DText>
      <ChipRow>
        {selectedFilters.map((item, index) => (
          <Chip key={`${item}-${index}`} label={t(item)} selected />
        ))}
      </ChipRow>
    </View>
  )
}

const ds = StyleSheet.create({
  container: { paddingBottom: space[2], gap: space[2] },
  title: { paddingHorizontal: space[4] }
})

export default AppliedFilters
