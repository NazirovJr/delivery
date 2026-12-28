// One thing, one word: no forbidden words in the Russian texts, no duplicate keys in any language.
const fs = require('fs')
const path = require('path')
const { parse } = require('@babel/parser')

const FORBIDDEN = /ресторан|заведени|merchant|ваучер|купон|тикет|запрос|обращени|поручени|самовывоз|ориентир|заказ принят|поддержк/i

const problems = []

function visit(node, file, russian) {
  const seen = new Set()
  for (const property of node.properties) {
    if (property.type !== 'ObjectProperty') continue
    const key = property.key.name ?? String(property.key.value)
    const at = `${file}:${property.loc.start.line} ${key}`
    if (seen.has(key)) problems.push(`${at}: duplicate key`)
    seen.add(key)
    const { value } = property
    if (value.type === 'ObjectExpression') visit(value, file, russian || key === 'ru')
    else if (russian && FORBIDDEN.test(value.value)) problems.push(`${at}: ${value.value}`)
  }
}

for (const file of ['ru.js', 'tg.js', 'en.js', 'support.js']) {
  const source = fs.readFileSync(path.join(__dirname, '../translations', file), 'utf8')
  for (const statement of parse(source, { sourceType: 'module' }).program.body) {
    const root = statement.declaration?.declarations?.[0]?.init
    if (root) visit(root, file, file === 'ru.js')
  }
}

if (problems.length) {
  process.stderr.write(`${problems.join('\n')}\n`)
  process.exit(1)
}
console.log('Word checks passed')
