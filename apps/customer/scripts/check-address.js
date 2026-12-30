const assert = require('assert')
const { transformFileSync } = require('@babel/core')
const Module = require('module')
const path = require('path')

const filename = path.resolve(__dirname, '../src/utils/address.js')
const loaded = new Module(filename)
loaded.paths = module.paths
loaded._compile(transformFileSync(filename, { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] }).code, filename)
const { addressLine, savedAddressText, samePoint, addressSummary, editParams, stepsAfterSave } = loaded.exports

// Coordinates and plus codes never reach the screen
assert.strictEqual(addressLine('Панҷакент, 39.4960, 67.6100'), 'Панҷакент')
assert.strictEqual(addressLine('39.4960, -67.6100'), '')
assert.strictEqual(addressLine('FJQ6+2X Panjakent, Tajikistan'), 'Panjakent, Tajikistan')
assert.strictEqual(addressLine('улица Рудаки, 12'), 'улица Рудаки, 12')
assert.strictEqual(addressLine('Current Location'), '')
assert.strictEqual(addressLine(undefined), '')

// Words are the address when there is no street text
assert.strictEqual(savedAddressText('', ' синие ворота ', ''), 'синие ворота')
assert.strictEqual(savedAddressText('ул. Рудаки', 'синие ворота', ''), 'ул. Рудаки')
assert.strictEqual(savedAddressText('старые слова', 'новые слова', 'старые слова'), 'новые слова')

assert.ok(samePoint({ latitude: 39.5, longitude: 67.6 }, { latitude: 39.50005, longitude: 67.6 }))
assert.ok(!samePoint({ latitude: 39.5, longitude: 67.6 }, { latitude: 39.501, longitude: 67.6 }))

assert.strictEqual(addressSummary({ deliveryAddress: 'ворота', details: 'ворота' }), 'ворота')
assert.strictEqual(addressSummary({ deliveryAddress: 'ул. Рудаки', details: null }), 'ул. Рудаки')

assert.strictEqual(editParams({ _id: '1', location: { coordinates: ['67.6', '39.5'] } }).latitude, 39.5)

assert.strictEqual(stepsAfterSave([{ name: 'Cart' }, { name: 'Addresses', params: { pick: true } }, { name: 'AddNewAddress' }]), 2)
assert.strictEqual(stepsAfterSave([{ name: 'Main' }, { name: 'Addresses' }, { name: 'AddNewAddress' }]), 1)
assert.strictEqual(stepsAfterSave([{ name: 'ErrandParcel' }, { name: 'AddNewAddress' }]), 1)

console.log('check-address: ok')
