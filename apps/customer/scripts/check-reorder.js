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

const { checkOrder, mergeCart } = load('../src/utils/reorder.js')

const restaurant = {
  categories: [{
    foods: [
      { _id: 'f1', isOutOfStock: false, variations: [{ _id: 'v1', addons: ['a1'] }, { _id: 'v2', addons: [], isOutOfStock: true }] },
      { _id: 'f2', isOutOfStock: true, variations: [{ _id: 'v3', addons: [] }] }
    ]
  }],
  addons: [{ _id: 'a1', options: ['o1', 'o2'], quantityMinimum: 0, quantityMaximum: 1 }],
  options: [{ _id: 'o1' }, { _id: 'o2' }]
}
const past = (food, variation, addons = []) => ({ food, variation: { _id: variation }, addons, quantity: 2, specialInstructions: 'no onion' })
const addon = (...ids) => [{ _id: 'a1', options: ids.map((_id) => ({ _id, price: 1 })) }]
const lineOf = (item, menu = restaurant) => checkOrder([item], menu)[0].line

assert.deepStrictEqual(lineOf(past('f1', 'v1', addon('o1'))), {
  _id: 'f1', quantity: 2, variation: { _id: 'v1' }, addons: [{ _id: 'a1', options: [{ _id: 'o1' }] }], specialInstructions: 'no onion'
})
assert.strictEqual(lineOf(past('gone', 'v1')), null)
assert.strictEqual(lineOf(past('f1', 'gone')), null)
assert.strictEqual(lineOf(past('f1', 'v2')), null)
assert.strictEqual(lineOf(past('f2', 'v3')), null)
assert.strictEqual(lineOf(past('f1', 'v1', addon('gone'))), null)
assert.strictEqual(lineOf(past('f1', 'v1', [{ _id: 'gone', options: [] }])), null)
assert.strictEqual(lineOf(past('f1', 'v1', addon('o1', 'o2'))), null)
// an add-on group that became required since the past order
assert.strictEqual(lineOf(past('f1', 'v1'), { ...restaurant, addons: [{ ...restaurant.addons[0], quantityMinimum: 1 }] }), null)
assert.strictEqual(lineOf(past('f1', 'v1'), null), null)

let count = 0
const key = () => `k${++count}`
const line = lineOf(past('f1', 'v1', addon('o1')))
const merged = mergeCart([], [line, line, { ...line, addons: [] }], key)
assert.deepStrictEqual(merged.map((item) => [item.key, item.quantity]), [['k1', 4], ['k2', 2]])

// a cart saved before: the same choice adds up and the saved object is not mutated
const saved = [{ key: 'old', _id: 'f1', quantity: 98, variation: { _id: 'v1' }, addons: line.addons }]
assert.deepStrictEqual(mergeCart(saved, [line], key), [{ ...saved[0], quantity: 99, specialInstructions: 'no onion' }])
assert.strictEqual(saved[0].quantity, 98)

console.log('reorder: ok')
