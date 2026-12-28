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

const { matchesText, isTooShort, searchState, sortDishes } = load('../src/utils/searchText.js')

assert(matchesText('чургот', 'Ҷурғот'))
assert(matchesText('джургот', 'Ҷурғот'))
assert(matchesText('  ОШИ   туйи ', 'Оши тӯйӣ'))
assert(matchesText('мед', 'Ме\u0308д'))
assert(matchesText('самарканди плов', 'Плов самаркандӣ'))
assert(matchesText('', 'Плов'))
assert(!matchesText('манту', 'Плов', null, undefined))
assert(isTooShort(' п '))

const state = (patch) => searchState({ query: 'плов', sent: 'плов', loading: false, ...patch })
const none = { restaurants: [], foods: [] }
assert.strictEqual(state({ query: 'п', sent: 'п' }), 'idle')
assert.strictEqual(state({ sent: 'пло', found: none }), 'loading')
assert.strictEqual(state({ loading: true, found: none }), 'loading')
assert.strictEqual(state({ error: new Error() }), 'error')
assert.strictEqual(state({ error: new Error(), found: none }), 'error')
assert.strictEqual(state({ found: none }), 'empty')
assert.strictEqual(state({ loading: true, found: { restaurants: [], foods: [{}] } }), 'results')

const hit = (id, isOutOfStock, open) => ({ food: { id, isOutOfStock }, restaurant: { open } })
const sorted = sortDishes([hit(1, true, true), hit(2, false, false), hit(3, false, true)], (r) => r.open)
assert.deepStrictEqual(sorted.map((h) => h.food.id), [3, 2, 1])

process.stdout.write('search: ok\n')
