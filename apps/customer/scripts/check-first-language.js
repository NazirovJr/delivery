const assert = require('assert')
const { transformFileSync } = require('@babel/core')
const Module = require('module')
const path = require('path')

const filename = path.resolve(__dirname, '../src/utils/firstLanguage.js')
const code = transformFileSync(filename, { babelrc: false, configFile: false, plugins: ['@babel/plugin-transform-modules-commonjs'] }).code
const loaded = new Module(filename)
loaded.filename = filename
loaded.paths = module.paths
loaded._compile(code, filename)
const { needsLanguageQuestion, highlightedLanguage } = loaded.exports

assert.strictEqual(needsLanguageQuestion(null, null), true)
assert.strictEqual(needsLanguageQuestion('ru', null), false)
assert.strictEqual(needsLanguageQuestion(null, 'jwt'), false)
assert.strictEqual(highlightedLanguage('tg'), 'tg')
assert.strictEqual(highlightedLanguage('en'), 'en')
assert.strictEqual(highlightedLanguage('uz'), 'ru')
assert.strictEqual(highlightedLanguage(undefined), 'ru')
console.log('first-language: ok')
