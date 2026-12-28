const assert = require('assert')
const { transformFileSync } = require('@babel/core')
const Module = require('module')
const path = require('path')

const stubs = {
  './errand': { isErrand: (o) => o?.kind === 'PARCEL' || o?.kind === 'SHOPPING' },
  './schedule': { isWaitingScheduled: (o) => !!o?.scheduledFor && !o?.releasedAt }
}
const filename = path.resolve(__dirname, '../src/utils/orderCancel.js')
const { code } = transformFileSync(filename, { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] })
const mod = new Module(filename)
mod.require = (id) => stubs[id]
mod._compile(code, filename)
const { canCancel, lateCancelKey, cancelReason, nothingToPay, elsewhereParams, moveToEnd } = mod.exports

const cafe = { _id: '1', shopType: 'restaurant' }
const order = (orderStatus, extra) => ({ orderStatus, restaurant: cafe, paymentMethod: 'COD', paidAmount: 0, ...extra })

assert.ok(canCancel(order('PENDING')))
assert.ok(canCancel(order('ACCEPTED', { scheduledFor: 'x' })))
assert.ok(!canCancel(order('ACCEPTED')))
assert.ok(!canCancel(order('ACCEPTED', { scheduledFor: 'x', releasedAt: 'y' })))
assert.ok(!canCancel(order('ASSIGNED', { scheduledFor: 'x' })))
assert.ok(!canCancel(undefined))

assert.strictEqual(lateCancelKey(order('ACCEPTED')), 'dsCancelLateCafe')
assert.strictEqual(lateCancelKey(order('ASSIGNED', { restaurant: null })), 'dsCancelLatePlace')
assert.strictEqual(lateCancelKey(order('PICKED')), 'dsCancelLateOnWay')
assert.strictEqual(lateCancelKey(order('ACCEPTED', { readyAt: '1' })), 'dsCancelLateReady')
assert.strictEqual(lateCancelKey(order('ASSIGNED', { kind: 'PARCEL' })), 'dsCancelLateErrand')
assert.strictEqual(lateCancelKey(order('PENDING')), null)
assert.strictEqual(lateCancelKey(order('DELIVERED')), null)
assert.strictEqual(lateCancelKey(order('CANCELLED')), null)

const t = (key, params) => (params ? `${key}:${params.reason}` : key)
const refused = (reasonCode, reason) => cancelReason(order('CANCELLEDBYREST', { reasonCode, reason }), t)
assert.strictEqual(refused('NO_PRODUCTS', 'x'), 'dsCancelReason:dsReasonNoProducts')
assert.strictEqual(refused('CLOSING', 'x'), 'dsCancelReason:dsReasonClosingCafe')
assert.strictEqual(refused(null, ' Нет света '), 'dsCancelReason:«Нет света»')
assert.strictEqual(refused('NEW_CODE', 'текст'), 'dsCancelReason:«текст»')
assert.strictEqual(refused('OTHER', 'Другое'), null)
assert.strictEqual(refused('CANCELLED_BY_CUSTOMER', 'cancelled by customer'), null)
assert.strictEqual(refused(null, ''), null)
assert.strictEqual(cancelReason(order('PENDING', { reason: 'x' }), t), null)

assert.ok(nothingToPay(order('CANCELLED')))
assert.ok(!nothingToPay(order('DELIVERED')))
assert.ok(!nothingToPay(order('CANCELLED', { paidAmount: 10 })))
assert.ok(!nothingToPay(order('CANCELLED', { transferStatus: 'CONFIRMED' })))
assert.ok(!nothingToPay(order('CANCELLED', { purchaseAmount: 40 })))

assert.strictEqual(elsewhereParams(order('CANCELLEDBYREST')).notFirst, '1')
assert.strictEqual(elsewhereParams(order('CANCELLED', { kind: 'SHOPPING' })), null)
assert.strictEqual(elsewhereParams(order('CANCELLED', { restaurant: null })), null)
assert.strictEqual(elsewhereParams(order('PENDING')), null)
assert.deepStrictEqual(moveToEnd([{ _id: '1' }, { _id: '2' }], '1'), [{ _id: '2' }, { _id: '1' }])

console.log('order-cancel: ok')
