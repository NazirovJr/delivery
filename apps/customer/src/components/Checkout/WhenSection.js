import React from 'react'
import { StyleSheet, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { formatRunAt, formatScheduledAt } from '../../utils/schedule'
import { DText, OptionRow, space } from '../../ui/dastras'
import { FieldError } from './FieldError'
import { RunSheet } from './ScheduleSheet'

// «Когда»: as soon as possible or a chosen time; areas with fixed runs offer only the runs
export const WhenSection = ({ time, areaTitle, minutes, closed, closedHint, onPickTime, onAsap, error }) => {
  const { t } = useTranslation()
  const { isRun, nextRuns, runAt, setRunAt, scheduledFor } = time

  return (
    <View style={ds.block}>
      <DText variant='h3'>{t('dsWhen')}</DText>
      {isRun
        ? <RunSheet areaTitle={areaTitle} runs={nextRuns} value={runAt} t={t} onApply={setRunAt} />
        : (
          <>
            {!closed && <OptionRow icon='scooter' title={t('dsAsap')} sub={minutes ? `~${minutes} ${t('mins')}` : undefined} checked={!scheduledFor} onPress={onAsap} />}
            <OptionRow icon='clock' title={scheduledFor ? formatScheduledAt(scheduledFor, t) : t('dsPickTime')} checked={!!scheduledFor} onPress={onPickTime} />
            {closed && !scheduledFor && !error && <DText variant='caption' color='inkMuted'>{closedHint}</DText>}
          </>
          )}
      <FieldError message={error} />
    </View>
  )
}

// The same choice in a few words, for the line above the button
export const whenText = (time, t) => {
  if (time.isRun) return time.runAt ? formatRunAt(time.runAt, t) : t('dsRunNone')
  return time.scheduledFor ? formatScheduledAt(time.scheduledFor, t) : t('dsAsap')
}

const ds = StyleSheet.create({
  block: { gap: space[2] }
})
