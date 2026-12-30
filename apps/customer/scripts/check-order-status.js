const assert = require('assert')
const { transformFileSync } = require('@babel/core')
const Module = require('module')
const path = require('path')

const loaded = {}
function load(filename) {
  if (loaded[filename]) return loaded[filename].exports
  const plugins = ['@babel/plugin-transform-modules-commonjs']
  if (filename.endsWith('.ts')) plugins.unshift('@babel/plugin-transform-typescript')
  const { code } = transformFileSync(filename, { babelrc: false, configFile: false, plugins })
  const mod = new Module(filename)
  mod.require = (id) => {
    if (id === '@dastras/core') return load(path.resolve(__dirname, '../../../packages/core/format/index.ts'))
    if (id === 'i18next') return { language: 'ru' }
    return load(path.resolve(path.dirname(filename), `${id}.js`))
  }
  loaded[filename] = mod
  mod._compile(code, filename)
  return mod.exports
}

const util = (name) => load(path.resolve(__dirname, `../src/utils/${name}.js`))
const { orderStatus } = util('orderStatus')
const { orderTime, orderTimeLine } = util('orderTime')

// 18:00 in Dushanbe
const now = Date.parse('2026-03-10T13:00:00Z')
const at = (min) => new Date(now + min * 60000).toISOString()
const cafe = { shopType: 'restaurant' }
const order = (orderStatus, extra) => ({ orderStatus, kind: 'FOOD', restaurant: cafe, ...extra })
const title = (o, options) => orderStatus(o, { now, ...options }).title

assert.strictEqual(title(order('PENDING')), 'dsStWaitCafe')
assert.strictEqual(title(order('PENDING', { restaurant: { shopType: 'grocery' } })), 'dsStWaitShop')
assert.strictEqual(title(order('PENDING', { restaurant: null })), 'dsStWaitPlace')
assert.strictEqual(title(order('PENDING', { kind: 'PARCEL' })), 'dsStErrandSent')
assert.strictEqual(title(order('ACCEPTED', { preparationTime: at(10) })), 'dsStCookingFindCourier')
assert.strictEqual(title(order('ACCEPTED', { preparationTime: at(-1) })), 'dsStFindCourier')
assert.strictEqual(title(order('ACCEPTED', { preparationTime: at(10), readyAt: at(0) })), 'dsStFindCourier')
assert.strictEqual(title(order('ACCEPTED', { ownDelivery: true, preparationTime: at(-1) })), 'dsStCooking')
assert.strictEqual(title(order('ACCEPTED', { scheduledFor: at(300) })), 'dsStScheduled')
assert.strictEqual(title(order('ACCEPTED', { scheduledFor: at(30), releasedAt: at(0), preparationTime: at(10) })), 'dsStCookingFindCourier')
assert.strictEqual(title(order('ACCEPTED', { isPickedUp: true })), 'dsStCooking')
assert.strictEqual(title(order('ACCEPTED', { isPickedUp: true, readyAt: at(0) })), 'dsLiveReady')
assert.strictEqual(title(order('ASSIGNED')), 'dsStToCafe')
assert.strictEqual(title(order('PICKED')), 'dsStOnWay')
assert.strictEqual(title(order('PICKED', { arrivedAt: at(0) })), 'dsCourierArrived')
assert.strictEqual(title(order('ACCEPTED', { kind: 'SHOPPING' })), 'dsStFindCourier')
assert.strictEqual(title(order('ASSIGNED', { kind: 'SHOPPING' })), 'dsStShopping')
assert.strictEqual(title(order('ASSIGNED', { kind: 'PARCEL' })), 'dsStToParcel')
assert.strictEqual(orderStatus(order('ACCEPTED', { courierSearchLong: true }), { now }).hint, 'dsStFindCourierLong')
assert.strictEqual(orderStatus(order('ACCEPTED'), { now }).hint, undefined)
assert.strictEqual(title(order('CANCELLEDBYREST')), 'dsStRefusedCafe')
assert.strictEqual(title(order('CANCELLED', { reasonCode: 'CANCELLED_BY_CUSTOMER' })), 'dsStCancelledByYou')
assert.strictEqual(title(order('CANCELLED', { reason: 'other' })), 'dsRCancelled')
assert.strictEqual(orderStatus(order('PICKED'), { now }).hint, undefined)
assert.strictEqual(orderStatus(order('PICKED'), { now, riderLocation: null }).hint, 'dsTrkLocStale')
assert.strictEqual(orderStatus(order('PICKED'), { now, riderLocation: { recordedAt: at(-1) } }).hint, undefined)
const done = orderStatus(order('DELIVERED'))
assert.strictEqual(done.step, done.steps.length)

const eta = { estimatedArrivalAt: at(45), windowStartAt: at(40), windowEndAt: at(55) }
assert.strictEqual(orderTime(order('PENDING', { eta }), { now }), null)
assert.strictEqual(orderTime(order('ACCEPTED'), { now }), null)
assert.deepStrictEqual(orderTime(order('ACCEPTED', { eta }), { now }), { from: now + 40 * 60000, to: now + 55 * 60000 })
assert.deepStrictEqual(orderTime(order('PICKED', { completionTime: at(20) }), { now }), { from: now + 15 * 60000, to: now + 30 * 60000 })
assert.deepStrictEqual(orderTime(order('PICKED', { eta: { windowStartAt: at(-30), windowEndAt: at(-15) } }), { now }), { late: true })
assert.strictEqual(orderTime(order('ACCEPTED', { eta, scheduledFor: at(300) }), { now }), null)
assert.deepStrictEqual(orderTime(order('ACCEPTED', { isPickedUp: true, completionTime: at(40) }), { now }), { readyBy: now + 40 * 60000 })
assert.strictEqual(orderTime(order('ACCEPTED', { isPickedUp: true, readyAt: at(0), completionTime: at(0) }), { now }), null)

const t = (key, params) => [key, ...Object.values(params || {})].join(' ')
assert.strictEqual(orderTimeLine(order('ACCEPTED', { eta }), t, { now }).text, 'dsEtaWindow  18:40 18:55')
const tomorrow = { windowStartAt: at(24 * 60), windowEndAt: at(24 * 60 + 15) }
assert.strictEqual(orderTimeLine(order('ACCEPTED', { eta: tomorrow }), (key, params) => (params ? `${key} ${params.day}` : 'Завтра'), { now }).text, 'dsEtaWindowDay завтра')
console.log('order-status: ok')
