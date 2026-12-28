const assert = require('assert')
const { transformFileSync } = require('@babel/core')
const Module = require('module')
const path = require('path')

function load(relativePath) {
  const filename = path.resolve(__dirname, relativePath)
  const code = transformFileSync(filename, {
    babelrc: false,
    configFile: false,
    plugins: ['@babel/plugin-transform-modules-commonjs']
  }).code
  const loaded = new Module(filename)
  loaded.filename = filename
  loaded.paths = module.paths
  loaded._compile(code, filename)
  return loaded.exports
}

const { calculateOrderPricing, resolveDelivery, estimateDelivery, totalKind, itemsKey } = load('../src/utils/orderPricing.js')

const cart = [{ price: '10.00', quantity: 2 }, { price: '5.00', quantity: 1 }]
const quote = { available: true, fee: 10, baseFee: 10, freeFrom: 50 }
const chosen = resolveDelivery({ placeChosen: true, quote })
const price = (input) => calculateOrderPricing({ cart, delivery: chosen, ...input })

// discount: rounded half up like the server's Decimal; tax is on goods after discount plus delivery
assert.deepStrictEqual(price({ discountPercent: 10, taxPercent: 5, delivery: { state: 'exact', base: 2.5 }, tip: 3 }), {
  goods: 25, discount: 2.5, deliveryState: 'exact', delivery: 2.5, deliveryBase: 2.5, freeFrom: 0, freeRemaining: 0, tax: 1.25, tip: 3, total: 29.25, missing: 0
})
assert.strictEqual(calculateOrderPricing({ cart: [{ price: '10.25', quantity: 1 }], discountPercent: 10 }).discount, 1.03)

// free delivery: the threshold is inclusive and counts goods after discount
const large = [{ price: '25.00', quantity: 2 }]
assert.deepStrictEqual([price({ cart: large }).total, price({ cart: large }).delivery, price({ cart: large }).deliveryBase], [50, 0, 10])
const discounted = price({ cart: large, discountPercent: 10 })
assert.deepStrictEqual([discounted.delivery, discounted.freeRemaining, discounted.total], [10, 5, 55])

// pickup: no delivery, the minimum order still applies
const pickup = price({ delivery: resolveDelivery({ pickup: true, quote }), minimumOrder: 30 })
assert.deepStrictEqual([pickup.delivery, pickup.total, pickup.missing, totalKind(pickup)], [0, 25, 5, 'exact'])

// minimum order: goods before discount, without delivery and tax
assert.strictEqual(price({ discountPercent: 50, taxPercent: 10, minimumOrder: 25 }).missing, 0)
assert.strictEqual(price({ minimumOrder: 45 }).missing, 20)

// only a server quote for a chosen place is exact
assert.strictEqual(totalKind(price({})), 'exact')
for (const input of [{ placeChosen: false, quote }, { placeChosen: true, quote, failed: true }, { placeChosen: true, estimate: { base: 15, freeFrom: 0 } }]) {
  assert.strictEqual(totalKind(price({ delivery: resolveDelivery(input) })), 'approximate')
}

// unknown delivery: the total has no delivery in it and no button shows it as the sum to pay
for (const [input, state] of [
  [{ placeChosen: true, loading: true }, 'loading'],
  [{ placeChosen: false }, 'unknown'],
  [{ placeChosen: true, quote: { available: false } }, 'unavailable'],
  [{ placeChosen: false, quote: { available: false } }, 'unknown']
]) {
  const result = price({ delivery: resolveDelivery(input) })
  assert.deepStrictEqual([result.deliveryState, result.total, totalKind(result)], [state, 25, 'none'])
}

assert.deepStrictEqual(estimateDelivery({ costType: 'fixed', deliveryRate: 15, freeDeliveryFrom: 100 }), { base: 15, freeFrom: 100 })
assert.deepStrictEqual(estimateDelivery({ costType: 'perKM', deliveryRate: 4, distance: 2.5, ownDelivery: true, freeDeliveryFrom: 100 }), { base: 10, freeFrom: 0 })
assert.strictEqual(estimateDelivery({ costType: 'perKM', deliveryRate: 4, distance: null }), null)

assert.deepStrictEqual([1, 2, 5, 11, 21].map((n) => itemsKey(n, 'ru')), ['dsItemsOne', 'dsItemsFew', 'dsItemsMany', 'dsItemsMany', 'dsItemsOne'])

const { populateCart } = load('../src/utils/populateCart.js')
const restaurant = {
  categories: [{ foods: [{ _id: 'food', title: 'Pizza', image: 'pizza.jpg', variations: [{ _id: 'large', title: 'Large', price: 10, addons: ['addon'] }] }] }],
  addons: [{ _id: 'addon' }],
  options: [{ _id: 'cheese', title: 'Cheese', price: 2 }]
}
const populated = populateCart(restaurant, [
  { key: 'item', _id: 'food', quantity: 2, variation: { _id: 'large' }, addons: [{ _id: 'addon', options: [{ _id: 'cheese' }] }] },
  { key: 'missing', _id: 'missing', quantity: 1, variation: { _id: 'none' } }
])

assert.strictEqual(populated.length, 1)
assert.strictEqual(populated[0].price, '12.00')
assert.deepStrictEqual(populated[0].optionsTitle, ['Cheese'])
assert.strictEqual(populated[0].cartItem.key, 'item')
console.log('Ordering utility checks passed')
