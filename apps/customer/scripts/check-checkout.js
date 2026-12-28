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

const { changeNotes, changeLine, orderInstructions, missingField, orderAddress, orderItems } = load('../src/utils/checkoutFlow.js')

assert.deepStrictEqual(changeNotes(12), [20, 50, 100])
assert.deepStrictEqual(changeNotes(50), [100, 200, 500])
assert.deepStrictEqual(changeNotes(230), [500])
assert.deepStrictEqual(changeNotes(700), [])
assert.deepStrictEqual(changeNotes(0), [])

assert.strictEqual(changeLine(null), '')
assert.strictEqual(orderInstructions(200, ' позвоните '), 'Сдача с 200 сомони\nпозвоните')
assert.strictEqual(orderInstructions(0, undefined), 'Без сдачи')
assert.strictEqual(orderInstructions(null, 'x'), 'x')

const ready = { available: true, open: true, cartCount: 1, location: { _id: 'a', details: 'синие ворота' } }
assert.strictEqual(missingField(ready), null)
assert.strictEqual(missingField({ ...ready, forOther: true, recipientOk: false }), 'recipient')
assert.strictEqual(missingField({ ...ready, available: false, scheduled: true }), 'unavailable')
assert.strictEqual(missingField({ ...ready, open: false }), 'closed')
assert.strictEqual(missingField({ ...ready, open: false, scheduled: true }), null)
assert.strictEqual(missingField({ ...ready, isRun: true, runAt: null }), 'run')
assert.strictEqual(missingField({ ...ready, location: null }), 'address')
assert.strictEqual(missingField({ ...ready, location: { _id: 'a', details: ' ' } }), 'landmark')
assert.strictEqual(missingField({ ...ready, location: null, isPickup: true }), null)
assert.strictEqual(missingField({ ...ready, location: {}, demoPlace: true }), null)

assert.strictEqual(orderAddress({ isPickup: true, location: null, merchantCoordinates: [67.6, 39.5] }).latitude, '39.5')
assert.strictEqual(orderAddress({ isPickup: false, location: { latitude: 1, longitude: 2 }, demoZoneId: 'z' }).demoZoneId, 'z')

assert.deepStrictEqual(orderItems([{ _id: 'f', quantity: 2, variation: { _id: 'v' }, addons: [{ _id: 'a', options: [{ _id: 'o' }] }] }]),
  [{ food: 'f', quantity: 2, variation: 'v', addons: [{ _id: 'a', options: ['o'] }], specialInstructions: undefined }])

console.log('checkout: ok')
