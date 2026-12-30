import { fmtTime } from '@dastras/core'
import { formatScheduledAt } from './schedule'

export const statusTitle = (status, t) => t(status.title, status.at ? { when: formatScheduledAt(status.at, t) } : undefined)

export const statusHint = (status, t) => (status.hint ? t(status.hint, status.hintAt ? { time: fmtTime(status.hintAt) } : undefined) : null)

export const statusSteps = (status, t) => status.steps.map(({ label, icon }) => ({ label: t(label), icon }))
