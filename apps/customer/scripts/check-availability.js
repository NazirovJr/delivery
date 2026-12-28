const assert = require('assert')
const { transformFileSync } = require('@babel/core')
const Module = require('module')
const path = require('path')

const DAY = 24 * 60 * 60 * 1000
let opensAt = null
const core = {
  nextOpening: () => opensAt,
  fmtTime: () => '09:00',
  fmtDayMonth: () => '31.12',
  isToday: (at, now) => Math.floor(at / DAY) === Math.floor(now / DAY)
}

const filename = path.resolve(__dirname, '../src/utils/availability.js')
const loaded = new Module(filename)
loaded.require = (id) => (id === '@dastras/core' ? core : require(id))
loaded._compile(transformFileSync(filename, { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] }).code, filename)
const { checkCart, closedText, isSoldOut } = loaded.exports

const t = (key, values) => [key, ...Object.values(values ?? {})].join(' ')
const cafe = { isAvailable: true, openingTimes: [] }
assert.strictEqual(closedText({ isAvailable: false }, t, 0), 'closedPaused')
assert.strictEqual(closedText(cafe, t, 0), 'dsClosed')
opensAt = 1
assert.strictEqual(closedText(cafe, t, 0), 'closedOpensAt 09:00')
opensAt = DAY
assert.strictEqual(closedText(cafe, t, 0), 'closedOpensOn dstomorrow 09:00')
opensAt = 3 * DAY
assert.strictEqual(closedText(cafe, t, 0), 'closedOpensOn 31.12 09:00')

assert.strictEqual(isSoldOut({ variations: [{ isOutOfStock: true }, { isOutOfStock: false }] }), false)
assert.strictEqual(isSoldOut({ variations: [{ isOutOfStock: true }] }), true)
assert.strictEqual(isSoldOut({ isOutOfStock: true, variations: [{}] }), true)
assert.strictEqual(isSoldOut({ variations: [] }), false)

const cart = [{ key: 'a' }, { key: 'b' }, { key: 'c' }]
assert.deepStrictEqual(checkCart(cart, [{ key: 'a', title: 'Плов' }, { key: 'b', title: 'Самбуса', soldOut: true }]), {
  soldOut: ['Самбуса'],
  gone: 1,
  keep: [{ key: 'a' }]
})
assert.deepStrictEqual(checkCart([], []), { soldOut: [], gone: 0, keep: [] })
console.log('Availability checks passed')
