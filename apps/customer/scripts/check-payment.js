const assert = require('assert')
const { transformFileSync } = require('@babel/core')
const Module = require('module')
const path = require('path')

const filename = path.resolve(__dirname, '../src/utils/payment.js')
const { code } = transformFileSync(filename, { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] })
const mod = new Module(filename)
mod._compile(code, filename)
const { cashDue, canTransfer, transferNotice } = mod.exports

const order = (extra) => ({ orderStatus: 'PICKED', kind: 'FOOD', orderAmount: 85, amountToCollect: 85, ...extra })
const keys = (extra) => transferNotice(order(extra))?.lines.map(([key]) => key)
const errand = { kind: 'SHOPPING', orderAmount: 15, amountToCollect: 55, purchaseAmount: 40 }

assert.strictEqual(cashDue(order()), 85)
assert.strictEqual(cashDue(order({ cashDue: 0 })), 0)
assert.strictEqual(cashDue(order({ transferStatus: 'PENDING' })), 0)
assert.strictEqual(cashDue(order({ transferStatus: 'REJECTED' })), 85)
assert.strictEqual(cashDue(order({ ...errand, transferStatus: 'CONFIRMED' })), 40)
assert.strictEqual(cashDue(undefined), 0)

assert.ok(canTransfer(order()))
for (const extra of [{ transferStatus: 'PENDING' }, { transferStatus: 'CONFIRMED' }, { transferStatus: 'REJECTED' }, { paymentStatus: 'PAID' },
  { ownDelivery: true }, { isPickedUp: true }, { orderStatus: 'DELIVERED' }, { orderStatus: 'CANCELLED' }]) assert.ok(!canTransfer(order(extra)))
assert.ok(!canTransfer(undefined))

assert.strictEqual(transferNotice(order()), null)
assert.deepStrictEqual(keys({ transferStatus: 'PENDING' }), ['dsTransferPending'])
assert.deepStrictEqual(keys({ transferStatus: 'CONFIRMED' }), ['dsTransferConfirmed'])
assert.deepStrictEqual(transferNotice(order({ transferStatus: 'REJECTED' })).lines, [['dsTransferRejectedSum', 85]])
assert.deepStrictEqual(keys({ transferStatus: 'REJECTED', orderStatus: 'DELIVERED' }), ['dsTransferRejectedDone'])
assert.strictEqual(transferNotice(order({ transferStatus: 'REJECTED', orderStatus: 'CANCELLED' })), null)
assert.deepStrictEqual(keys({ transferStatus: 'PENDING', orderStatus: 'CANCELLED' }), ['dsTransferChecking'])
assert.deepStrictEqual(transferNotice(order({ ...errand, transferStatus: 'PENDING' })).lines, [['dsTransferPendingFee'], ['dsCashPurchasesSum', 40]])
assert.deepStrictEqual(keys({ ...errand, purchaseAmount: null, transferStatus: 'CONFIRMED' }), ['dsTransferConfirmedFee', 'dsCashPurchases'])
assert.deepStrictEqual(keys({ ...errand, transferStatus: 'CONFIRMED', orderStatus: 'DELIVERED' }), ['dsTransferConfirmedFee'])

console.log('payment: ok')
