const assert = require('assert')
const { transformFileSync } = require('@babel/core')
const Module = require('module')
const path = require('path')

const filename = path.resolve(__dirname, '../src/utils/dataTime.js')
const code = transformFileSync(filename, { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] }).code
const loaded = new Module(filename)
loaded.filename = filename
loaded.paths = module.paths
loaded._compile(code, filename)
const { createDataTimes, dataTimeKey, menuFetchPolicy } = loaded.exports

async function main() {
  assert.strictEqual(dataTimeKey('Restaurant', { id: 'r1' }), 'Restaurant:r1')
  assert.strictEqual(dataTimeKey('Order', {}), null)
  assert.strictEqual(dataTimeKey('GetUsersActiveOrders', { page: 2 }), 'GetUsersActiveOrders')
  assert.strictEqual(dataTimeKey('Profile'), null)

  assert.strictEqual(menuFetchPolicy(null, 100000), 'cache-and-network')
  assert.strictEqual(menuFetchPolicy(90000, 100000), 'cache-first')
  assert.strictEqual(menuFetchPolicy(30000, 100000), 'cache-and-network')

  const items = new Map()
  const storage = {
    getItem: async(key) => items.get(key) ?? null,
    setItem: async(key, value) => { items.set(key, value) },
    removeItem: async(key) => { items.delete(key) }
  }
  let clock = 1000
  const create = () => createDataTimes({ storage, storageKey: 'k', now: () => clock })

  const first = create()
  assert.strictEqual(first.latest(['Order:1']), null)
  first.record('Order:1')
  clock = 2000
  first.record('GetUsersActiveOrders')
  assert.strictEqual(first.latest(['Order:1', 'GetUsersActiveOrders']), 2000)

  const restarted = create()
  await restarted.load()
  assert.strictEqual(restarted.latest(['Order:1']), 1000)
  restarted.clear()
  assert.strictEqual(restarted.latest(['Order:1']), null)
  assert.strictEqual(items.has('k'), false)
  console.log('data-time: ok')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
