const assert = require('assert')
const { transformFileSync } = require('@babel/core')
const Module = require('module')
const path = require('path')

const filename = path.resolve(__dirname, '../src/utils/funnel.js')
const loaded = new Module(filename)
loaded._compile(transformFileSync(filename, { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] }).code, filename)
const { createFunnel, routeStep, VISIT_PAUSE_MS } = loaded.exports

let clock = 1_000_000_000
const sent = []
const funnel = createFunnel(() => clock)
funnel.connect((step) => sent.push(step))

funnel.reach('opened')
funnel.reach(routeStep('Restaurant'))
funnel.reach(routeStep('Restaurant'))
funnel.reach(routeStep('OrderDetail'))
assert.deepStrictEqual(sent, ['opened', 'merchant'])

clock += VISIT_PAUSE_MS
funnel.reach('opened')
assert.strictEqual(sent.length, 2, 'a short break is the same visit')

clock += VISIT_PAUSE_MS + 1
funnel.reach('opened')
assert.deepStrictEqual(sent, ['opened', 'merchant', 'opened'])
console.log('Funnel checks passed')
