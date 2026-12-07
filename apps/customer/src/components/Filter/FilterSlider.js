import React, { useMemo } from 'react'
import { ScrollView, View, StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Button, Chip, ChipRow, DText, IconButton, OptionRow, space } from '../../ui/dastras'
import { FILTER_TYPE } from '../../utils/enums'

const cloneFiltersState = (filters = {}) =>
  Object.keys(filters).reduce((acc, key) => {
    const filter = filters[key] || {}
    acc[key] = {
      ...filter,
      values: Array.isArray(filter.values) ? [...filter.values] : [],
      selected: Array.isArray(filter.selected) ? [...filter.selected] : []
    }
    return acc
  }, {})

const Filters = ({ filters, setFilters, applyFilters, onClose }) => {
  const { t } = useTranslation()

  const safeFilters = useMemo(() => cloneFiltersState(filters), [filters])

  const handleValueSelection = (filterTitle, filterValue) => {
    const nextFilters = cloneFiltersState(safeFilters)
    const selectedFilter = nextFilters[filterTitle]
    if (selectedFilter.type === FILTER_TYPE.RADIO) {
      selectedFilter.selected = [filterValue]
    } else {
      const index = selectedFilter.selected.indexOf(filterValue)
      if (index > -1) {
        selectedFilter.selected = selectedFilter.selected.filter((a) => a !== filterValue)
      } else selectedFilter.selected = [...selectedFilter.selected, filterValue]
    }
    setFilters(nextFilters)
  }

  const clearFilters = () => {
    const cleared = Object.keys(safeFilters).reduce((acc, key) => {
      acc[key] = { ...safeFilters[key], selected: [] }
      return acc
    }, {})
    setFilters(cleared)
    applyFilters(cleared)
  }

  const anySelected = Object.values(safeFilters).some((f) => (f.selected || []).length > 0)

  return (
    <ScrollView contentContainerStyle={ds.content} showsVerticalScrollIndicator={false}>
      <View style={ds.head}>
        <DText variant='h2' style={{ flex: 1 }}>{t('filters')}</DText>
        <IconButton icon='close' variant='ghost' label={t('close')} onPress={onClose} />
      </View>

      {Object.keys(safeFilters).map((filter) => {
        const { type, values, selected } = safeFilters[filter]
        return (
          <View style={ds.section} key={filter}>
            <DText variant='h3' style={ds.pad}>{t(filter)}</DText>
            {type === FILTER_TYPE.RADIO
              ? (
              <View style={[ds.pad, ds.options]}>
                {values.map((item, idx) => (
                  <OptionRow key={item + idx} title={t(item)} checked={selected.includes(item)} onPress={() => handleValueSelection(filter, item)} />
                ))}
              </View>
                )
              : (
              <ChipRow>
                {values.map((item, idx) => (
                  <Chip key={item + idx} label={t(item)} selected={selected.includes(item)} onPress={() => handleValueSelection(filter, item)} />
                ))}
              </ChipRow>
                )}
          </View>
        )
      })}

      <View style={[ds.pad, ds.actions]}>
        {anySelected && <Button variant='quiet' size='lg' block label={t('clearAll')} onPress={clearFilters} />}
        <Button variant='primary' size='lg' block label={t('apply')} onPress={() => applyFilters(safeFilters)} />
      </View>
    </ScrollView>
  )
}

const ds = StyleSheet.create({
  content: { paddingTop: space[4], paddingBottom: space[6], gap: space[5] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4] },
  section: { gap: space[3] },
  pad: { paddingHorizontal: space[4] },
  options: { gap: space[2] },
  actions: { gap: space[2] }
})

export default Filters
