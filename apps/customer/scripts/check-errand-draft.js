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

const { parseErrandDraft, joinPickup } = load('../src/utils/errandDraft.js')

const now = 1000000
const leadMs = 1000
const parse = (value) => parseErrandDraft(JSON.stringify(value), { now, leadMs })

assert.strictEqual(parseErrandDraft(null, { now, leadMs }), null)
assert.strictEqual(parseErrandDraft('{broken', { now, leadMs }), null)
assert.deepStrictEqual(parse({ details: 'bread', budget: 5, forOther: true, junk: 'x' }), { details: 'bread', forOther: true })
assert.deepStrictEqual(parse({ pickupPoint: { latitude: 39.5, longitude: 67.6 } }).pickupPoint, { latitude: 39.5, longitude: 67.6 })
assert.strictEqual(parse({ pickupPoint: { latitude: null, longitude: 67.6 } }).pickupPoint, undefined)

assert.strictEqual(parse({ scheduledFor: now + leadMs }).scheduledFor, now + leadMs)
assert.strictEqual(parse({ scheduledFor: now + 500 }).scheduledFor, undefined, 'too soon')
assert.strictEqual(parse({ scheduledFor: now + 500, sentFor: now + 500 }).scheduledFor, now + 500, 'a retry keeps its time')
assert.strictEqual(parse({ scheduledFor: now - 1, sentFor: now - 1 }).scheduledFor, undefined, 'past')

assert.strictEqual(joinPickup(' Rudaki 1 ', ' blue gate '), 'Rudaki 1, blue gate')
assert.strictEqual(joinPickup('', 'blue gate'), 'blue gate')
const long = joinPickup('a'.repeat(300), 'blue gate')
assert.strictEqual(long.length, 255)
assert.ok(long.endsWith(', blue gate'))

console.log('Errand draft checks passed')
