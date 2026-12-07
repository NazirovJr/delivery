import React from 'react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '../../ui/dastras'
import { useFavorite } from './useFavorite'

const FavoriteButton = ({ restaurantId }) => {
  const { t } = useTranslation()
  const { isFavorite, loading, toggleFavorite } = useFavorite(restaurantId)

  return (
    <IconButton
      icon='heart'
      label={t('dsFavourite')}
      variant={isFavorite ? 'blue' : 'glass'}
      disabled={loading}
      onPress={toggleFavorite}
    />
  )
}

export default FavoriteButton
