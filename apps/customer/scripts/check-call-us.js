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
  loaded.require = (id) => id === './errand' ? load('../src/utils/errand.js') : id === './payment' ? load('../src/utils/payment.js') : id === '../ui/dastras' ? {} : require(id)
  loaded._compile(code, filename)
  return loaded.exports
}

const { storeCall } = load('../src/utils/storeCall.js')

const order = (shopType, extra) => ({ restaurant: { phone: '+992 92 000 0000', shopType }, ...extra })

assert.strictEqual(storeCall(order('restaurant')).labelKey, 'dsCallCafe')
assert.strictEqual(storeCall(order('grocery')).labelKey, 'dsCallShop')
assert.strictEqual(storeCall(order('pharmacy')).labelKey, 'dsCallShop')
assert.strictEqual(storeCall(order(null)).labelKey, 'dsCallCafeOrShop')
assert.strictEqual(storeCall(order('restaurant', { kind: 'FOOD' })).phone, '+992 92 000 0000')
assert.strictEqual(storeCall(order('grocery', { kind: 'SHOPPING' })), null)
assert.strictEqual(storeCall(order('grocery', { kind: 'PARCEL' })), null)
assert.strictEqual(storeCall({ restaurant: { phone: '  ' } }), null)
assert.strictEqual(storeCall({ restaurant: null }), null)
assert.strictEqual(storeCall(undefined), null)

console.log('call-us checks passed')
