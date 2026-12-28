// Font scaling stays on: never `allowFontScaling={false}`, and no cap below 1.3.
const fs = require('fs')
const path = require('path')

const roots = ['../App.js', '../src', '../../../design/kit'].map((p) => path.join(__dirname, p))
const files = (target) => {
  if (!fs.statSync(target).isDirectory()) return /\.(js|jsx|ts|tsx)$/.test(target) ? [target] : []
  return fs.readdirSync(target).filter((name) => name !== 'node_modules').flatMap((name) => files(path.join(target, name)))
}

const bad = roots.flatMap(files).filter((file) => {
  const text = fs.readFileSync(file, 'utf8')
  const lowCap = [...text.matchAll(/maxFontSizeMultiplier=\{([\d.]+)\}/g)].some((match) => Number(match[1]) < 1.3)
  return lowCap || /allowFontScaling\s*[=:]\s*\{?\s*false/.test(text)
})

if (bad.length) {
  console.error(`Font scaling is turned off or capped below 1.3:\n${bad.join('\n')}`)
  process.exit(1)
}
console.log('touch: font scaling is on everywhere')
