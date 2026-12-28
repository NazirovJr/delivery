// The server applies the same rules (backend/apps/catalog/search.py)
const LETTERS = { ё: 'е', ҳ: 'х', қ: 'к', ғ: 'г', ӣ: 'и', ӯ: 'у', ҷ: 'ч' }

export const normaliseText = (text) =>
  String(text ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[ёҳқғӣӯҷ]/g, (letter) => LETTERS[letter])
    .replace(/дж/g, 'ч')
    .replace(/\s+/g, ' ')
    .trim()

// Every word of the query occurs in one of the texts
export const matchesText = (query, ...texts) => {
  const hay = texts.map(normaliseText).join(' ')
  return normaliseText(query).split(' ').every((word) => hay.includes(word))
}

export const isTooShort = (query) => normaliseText(query).replace(/ /g, '').length < 2

// "empty" only once the server has answered for exactly this query
export const searchState = ({ query, sent, loading, error, found }) => {
  if (isTooShort(query)) return 'idle'
  if (query !== sent) return 'loading'
  if (found?.restaurants?.length || found?.foods?.length) return 'results'
  if (loading) return 'loading'
  return error || !found ? 'error' : 'empty'
}

// What can be ordered now goes first, the server's order otherwise
export const sortDishes = (hits, isOpen) => {
  const rank = ({ food, restaurant }) => (food.isOutOfStock ? 2 : isOpen(restaurant) ? 0 : 1)
  return [...hits].sort((a, b) => rank(a) - rank(b))
}
