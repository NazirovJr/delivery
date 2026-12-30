import { useMemo } from 'react'
import { gql, useQuery } from '@apollo/client'
import { useTranslation } from 'react-i18next'
import { GET_SUB_CATEGORIES, popularItems } from '../../apollo/queries'
import { isSoldOut } from '../../utils/availability'
import { menuSections, popularDishes } from '../../utils/menu'

const POPULAR_ITEMS = gql`
  ${popularItems}
`

// The menu as list rows and category chips: the same for a cafe and a shop
export default function useMenu(restaurant, restaurantId) {
  const { t } = useTranslation()
  const { data: popular } = useQuery(POPULAR_ITEMS, { variables: { restaurantId } })
  const { data: subs } = useQuery(GET_SUB_CATEGORIES)

  return useMemo(() => {
    const sections = menuSections(restaurant?.categories, subs?.subCategories)
    const foods = sections.flatMap((section) => section.groups.flatMap((group) => group.foods))
    const top = popularDishes(foods, popular?.popularItems, isSoldOut)
    if (top.length) sections.unshift({ id: 'popular', title: t('Popular'), groups: [{ id: 'popular', title: null, foods: top }] })

    const rows = [{ key: 'hero', type: 'hero' }, { key: 'category-tabs', type: 'category-tabs' }]
    sections.forEach((section, categoryIndex) => {
      rows.push({ key: `section-${section.id}`, type: 'section-title', title: section.title, categoryIndex })
      section.groups.forEach((group) => {
        if (group.title) rows.push({ key: `sub-${section.id}-${group.id}`, type: 'sub-title', title: group.title, categoryIndex })
        group.foods.forEach((food) => rows.push({ key: `food-${section.id}-${food._id}`, type: 'food', food, categoryIndex }))
      })
    })

    return {
      rows,
      categories: sections.map((section, categoryIndex) => ({ key: section.id, title: section.title, categoryIndex }))
    }
  }, [restaurant, subs, popular, t])
}
