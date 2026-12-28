// What the merchant screen lists and how a dish is counted; no imports, checked by scripts/check-menu.js
export const POPULAR_MIN = 3
export const POPULAR_MAX = 6
const SHORT_MENU = 8

// popular: [{ id }] ordered by the server (delivered orders, all time)
export function popularDishes(foods, popular, isSoldOut) {
  if (foods.length <= SHORT_MENU) return []
  const byId = new Map(foods.map((food) => [food._id, food]))
  const top = (popular ?? []).map((item) => byId.get(item?.id)).filter((food) => food && !isSoldOut(food))
  return top.length < POPULAR_MIN ? [] : top.slice(0, POPULAR_MAX)
}

// Every dish stays listed: those outside a subcategory come first, without a heading
export function menuSections(categories, subCategories) {
  return (categories ?? []).filter((category) => category?.foods?.length).map((category) => {
    const subs = (subCategories ?? [])
      .filter((sub) => sub.parentCategoryId === category._id)
      .sort((a, b) => a.title.localeCompare(b.title))
    const known = new Set(subs.map((sub) => sub._id))
    const groups = [
      { id: category._id, title: null, foods: category.foods.filter((food) => !known.has(food.subCategory)) },
      ...subs.map((sub) => ({ id: sub._id, title: sub.title, foods: category.foods.filter((food) => food.subCategory === sub._id) }))
    ]
    return { id: category._id, title: category.title, groups: groups.filter((group) => group.foods.length) }
  })
}

// One variation and nothing to choose: it can be counted right on the card
export const isSimpleDish = (food) => food?.variations?.length === 1 && food.variations[0].addons?.length === 0

export const dishQuantity = (cart, foodId) =>
  (cart ?? []).reduce((sum, line) => (line._id === foodId ? sum + line.quantity : sum), 0)
