const assert = require('assert')
const { transformFileSync } = require('@babel/core')
const Module = require('module')
const path = require('path')

const filename = path.resolve(__dirname, '../src/utils/voiceNote.js')
const loaded = new Module(filename)
loaded.paths = module.paths
loaded._compile(transformFileSync(filename, { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] }).code, filename)
const { hasNote, unsent, voiceInput, savedVoiceUrl, clock } = loaded.exports

assert.strictEqual(hasNote(null, null), false)
assert.strictEqual(hasNote(null, 'https://x/voice/1'), true)
assert.strictEqual(hasNote({ voiceId: '2', uri: 'file:a' }, null), true)
// A new recording that was not sent does not count, and neither does a deleted one
assert.strictEqual(hasNote({ uri: 'file:a' }, 'https://x/voice/1'), false)
assert.strictEqual(hasNote({ removed: true }, 'https://x/voice/1'), false)

assert.strictEqual(unsent(null), false)
assert.strictEqual(unsent({ busy: true }), true)
assert.strictEqual(unsent({ uri: 'file:a' }), true)
assert.strictEqual(unsent({ uri: 'file:a', voiceId: '2' }), false)

assert.deepStrictEqual(voiceInput(null), {})
assert.deepStrictEqual(voiceInput({ voiceId: '2', uri: 'file:a' }), { voiceId: '2' })
assert.deepStrictEqual(voiceInput({ removed: true }), { voiceId: '' })

assert.strictEqual(savedVoiceUrl([{ _id: '1', voiceUrl: 'u' }], '1'), 'u')
assert.strictEqual(savedVoiceUrl([{ _id: '1' }], '1'), null)
assert.strictEqual(savedVoiceUrl(undefined, undefined), null)

assert.strictEqual(clock(7.9), '0:07')
assert.strictEqual(clock(31), '0:30')

console.log('voice: ok')
