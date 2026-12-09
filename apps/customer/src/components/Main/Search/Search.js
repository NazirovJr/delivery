import React from 'react'
import { useTranslation } from 'react-i18next'
import { SearchField } from '../../../ui/dastras'

function Search({ search, setSearch, placeHolder }) {
  const { t } = useTranslation()
  return (
    <SearchField
      placeholder={placeHolder}
      accessibilityLabel={placeHolder}
      value={search}
      onChangeText={setSearch}
      onClear={search ? () => setSearch('') : undefined}
      clearLabel={t('dsClear')}
    />
  )
}

export default Search
