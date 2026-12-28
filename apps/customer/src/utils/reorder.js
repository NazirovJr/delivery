// The server rejects a larger line.
const MAX_QUANTITY = 99

const sameItemKey = (item) => [
  item._id,
  item.variation?._id,
  (item.addons ?? []).map((addon) => `${addon._id}:${(addon.options ?? []).map((option) => option._id).sort().join('.')}`).sort().join('|')
].join('/')

// The past choice must still pass the server's add-on rules.
function matchAddons(variation, past, addonById, optionIds) {
  const allowed = variation.addons ?? []
  const chosen = []
  for (const addon of past) {
    const current = addonById.get(addon._id)
    const options = addon.options ?? []
    if (!current || !allowed.includes(addon._id)) return null
    if (options.some((option) => !optionIds.has(option._id) || !current.options?.includes(option._id))) return null
    const minimum = current.quantityMinimum ?? 0
    if (options.length < minimum || options.length > Math.max(current.quantityMaximum ?? 0, minimum)) return null
    chosen.push({ _id: addon._id, options: options.map(({ _id }) => ({ _id })) })
  }
  const missesRequired = allowed.some((id) => addonById.get(id)?.quantityMinimum > 0 && !chosen.some((addon) => addon._id === id))
  return missesRequired ? null : chosen
}

// One entry per past order item; `line` is a cart item without its key, or null when it cannot be ordered now.
export function checkOrder(orderItems, restaurant) {
  const foods = restaurant?.categories?.flatMap((category) => category.foods) ?? []
  const foodById = new Map(foods.map((food) => [food._id, food]))
  const addonById = new Map((restaurant?.addons ?? []).map((addon) => [addon._id, addon]))
  const optionIds = new Set((restaurant?.options ?? []).map((option) => option._id))

  return (orderItems ?? []).map((item) => {
    const food = foodById.get(item.food)
    const variation = food?.variations.find((v) => v._id === item.variation?._id)
    const addons = variation && !food.isOutOfStock && !variation.isOutOfStock
      ? matchAddons(variation, item.addons ?? [], addonById, optionIds)
      : null
    const line = addons && {
      _id: food._id,
      quantity: item.quantity,
      variation: { _id: variation._id },
      addons,
      specialInstructions: item.specialInstructions || ''
    }
    return { item, line: line || null }
  })
}

export function mergeCart(cart, lines, createKey) {
  const next = [...(cart ?? [])]
  for (const line of lines) {
    const index = next.findIndex((item) => sameItemKey(item) === sameItemKey(line))
    if (index < 0) {
      next.push({ key: createKey(), ...line })
    } else {
      next[index] = {
        ...next[index],
        quantity: Math.min(next[index].quantity + line.quantity, MAX_QUANTITY),
        specialInstructions: next[index].specialInstructions || line.specialInstructions
      }
    }
  }
  return next
}
