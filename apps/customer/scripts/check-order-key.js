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

const { createOrderKeys, orderFingerprint, sendOnce, singleFlight, ORDER_KEY_TTL_MS } = load('../src/utils/orderKey.js')

const order = {
  restaurant: 'r1',
  orderInput: [{ food: 'f1', quantity: 1, variation: 'v1', addons: [], specialInstructions: '' }],
  paymentMethod: 'COD',
  tipping: 2,
  isPickedUp: false,
  orderDate: new Date(0),
  deliveryCharges: 10,
  taxationAmount: 1,
  address: { deliveryAddress: 'Rudaki 1', latitude: '39.495149', longitude: '67.609351' }
}
const print = (patch) => orderFingerprint('u1', { ...order, ...patch })

async function main() {
  const items = new Map()
  const storage = {
    getItem: async(key) => items.get(key) ?? null,
    setItem: async(key, value) => { items.set(key, value) },
    removeItem: async(key) => { items.delete(key) }
  }
  let time = 0
  let count = 0
  const create = (store = storage) => createOrderKeys({ storage: store, uuid: () => `key-${++count}`, now: () => time })

  assert.strictEqual(print({ orderDate: new Date(), deliveryCharges: 15, taxationAmount: 2 }), print())
  // coordinates as context/Location.js restores them after a restart
  assert.strictEqual(print({ address: { ...order.address, latitude: '39.4951', longitude: '67.6094' } }), print())
  assert.notStrictEqual(print({ tipping: 3 }), print())
  assert.notStrictEqual(orderFingerprint('u2', order), print())

  const keys = create()
  const first = await keys.claim('food', print())
  time += ORDER_KEY_TTL_MS - 1
  assert.strictEqual(await keys.claim('food', print({ deliveryCharges: 20 })), first, 'reuse within 30 min')
  time += ORDER_KEY_TTL_MS - 1
  assert.strictEqual(await create().claim('food', print()), first, 'reuse after a restart, counted from the last attempt')
  assert.notStrictEqual(await create().claim('errand', print()), first, 'separate slots')
  time += ORDER_KEY_TTL_MS
  const expired = await create().claim('food', print())
  assert.notStrictEqual(expired, first, 'new key after expiry')
  const changed = await create().claim('food', print({ orderInput: [{ ...order.orderInput[0], quantity: 2 }] }))
  assert.notStrictEqual(changed, expired, 'new key for a changed cart')

  const done = create()
  const placed = await done.claim('food', print())
  await done.clear('food')
  assert.notStrictEqual(await done.claim('food', print()), placed, 'cleared after success')

  const fail = async() => { throw new Error('storage') }
  const broken = create({ getItem: fail, setItem: fail, removeItem: fail })
  const kept = await broken.claim('food', print())
  assert.strictEqual(await broken.claim('food', print()), kept, 'memory fallback')
  await broken.clear('food')
  assert.notStrictEqual(await broken.claim('food', print()), kept)

  // The response was lost, then the order was cancelled: the same cart must become a new order
  const retry = create()
  const lost = await retry.claim('food', print())
  const used = []
  const reply = async(key) => { used.push(key); return { data: { placeOrder: { orderStatus: key === lost ? 'CANCELLED' : 'PENDING' } } } }
  const result = await sendOnce(retry, 'food', print(), reply)
  assert.strictEqual(used[0], lost)
  assert.strictEqual(used.length, 2)
  assert.strictEqual(result.data.placeOrder.orderStatus, 'PENDING')
  assert.strictEqual(items.has('orderKey:food'), false, 'cleared after success')
  // No answer: the key stays for the next attempt
  await sendOnce(retry, 'food', print(), async(key) => { used.push(key); return { data: undefined } })
  await sendOnce(retry, 'food', print(), async(key) => { used.push(key); return { data: { placeOrder: { orderStatus: 'ACCEPTED' } } } })
  assert.strictEqual(used[3], used[2])

  const once = singleFlight()
  let sent = 0
  const send = async() => ++sent
  await Promise.all([once(send), once(send)])
  await once(send)
  assert.strictEqual(sent, 2, 'a double tap sends once')

  console.log('Order key checks passed')
}

main().catch((error) => {
  process.stderr.write(`${error.stack}\n`)
  process.exit(1)
})
