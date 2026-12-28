const assert = require('assert')
const { transformFileSync } = require('@babel/core')
const Module = require('module')
const path = require('path')

const filename = path.resolve(__dirname, '../src/utils/menu.js')
const loaded = new Module(filename)
loaded._compile(transformFileSync(filename, { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] }).code, filename)
const { popularDishes, menuSections, isSimpleDish, dishQuantity } = loaded.exports

const foods = Array.from({ length: 10 }, (_, i) => ({ _id: `f${i}`, sold: i === 0 }))
const sold = (food) => food.sold
const ranked = foods.map((food) => ({ id: food._id }))
assert.deepStrictEqual(popularDishes(foods, ranked, sold).map((f) => f._id), ['f1', 'f2', 'f3', 'f4', 'f5', 'f6'])
assert.deepStrictEqual(popularDishes(foods, ranked.slice(0, 3), sold), [], 'two orderable are not enough')
assert.deepStrictEqual(popularDishes(foods.slice(0, 8), ranked, sold), [], 'a short menu has no popular block')
assert.deepStrictEqual(popularDishes(foods, undefined, sold), [])
assert.deepStrictEqual(popularDishes(foods, [{ id: 'gone' }], sold), [])

const sections = menuSections(
  [
    { _id: 'c1', title: 'Milk', foods: [{ _id: 'a', subCategory: 's2' }, { _id: 'b' }, { _id: 'c', subCategory: 's1' }, { _id: 'd', subCategory: 'deleted' }] },
    { _id: 'c2', title: 'Empty', foods: [] }
  ],
  [{ _id: 's2', title: 'B', parentCategoryId: 'c1' }, { _id: 's1', title: 'A', parentCategoryId: 'c1' }, { _id: 's3', title: 'C', parentCategoryId: 'c1' }]
)
assert.deepStrictEqual(sections.map((s) => s.id), ['c1'])
assert.deepStrictEqual(sections[0].groups.map((g) => [g.title, g.foods.map((f) => f._id).join()]), [[null, 'b,d'], ['A', 'c'], ['B', 'a']])
assert.deepStrictEqual(menuSections(undefined, undefined), [])

assert.strictEqual(isSimpleDish({ variations: [{ addons: [] }] }), true)
assert.strictEqual(isSimpleDish({ variations: [{ addons: ['x'] }] }), false)
assert.strictEqual(isSimpleDish({ variations: [{ addons: [] }, { addons: [] }] }), false)
assert.strictEqual(isSimpleDish({ variations: [{}] }), false, 'unknown options are not "none"')
assert.strictEqual(dishQuantity([{ _id: 'a', quantity: 2 }, { _id: 'b', quantity: 5 }, { _id: 'a', quantity: 1 }], 'a'), 3)

console.log('check:menu passed')
