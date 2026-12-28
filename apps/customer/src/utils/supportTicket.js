// Old questions were saved with English words in front
export const ticketTitle = (title, t) => (title ?? '').replace(/^Order Issue(?=\s*-)/, t('order_issue_title'))
export const ticketText = (text) => (text ?? '').replace(/^Order ID:[^\n]*\n+/, '')
