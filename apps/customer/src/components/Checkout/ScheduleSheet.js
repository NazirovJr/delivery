import React, { useMemo, useState } from 'react'
import { View, StyleSheet } from 'react-native'
import { fmtTime } from '@dastras/core'
import { Button, Chip, ChipRow, DText, space } from '../../ui/dastras'
import { FieldError } from './FieldError'
import { buildScheduleSlots, formatRunAt, formatScheduleDay } from '../../utils/schedule'

export const ScheduleSheet = ({ openingTimes, value, onApply, hint, noAsap, t }) => {
  const days = useMemo(() => buildScheduleSlots(openingTimes), [openingTimes, value])
  const [wanted, setScheduled] = useState(!!value)
  const scheduled = noAsap || wanted
  const [picked, setPicked] = useState(value)
  const [dayIndex, setDayIndex] = useState(0)
  const [tried, setTried] = useState(false)
  const day = days[Math.min(dayIndex, days.length - 1)]
  const apply = () => (scheduled && !picked ? setTried(true) : onApply(scheduled ? picked : null))

  return (
    <View style={ds.root}>
      <ChipRow style={ds.row}>
        {!noAsap && <Chip label={t('dsAsap')} selected={!scheduled} onPress={() => setScheduled(false)} />}
        <Chip label={t('dsScheduleFor')} icon='clock' selected={scheduled} onPress={() => setScheduled(true)} />
      </ChipRow>
      {scheduled && (day
        ? (
          <>
            <DText variant='caption' color='inkMuted'>{hint || t('dsScheduleHint')}</DText>
            <ChipRow style={ds.row}>
              {days.map((item, index) => (
                <Chip key={item.day} label={formatScheduleDay(item.day, t)} selected={item === day} onPress={() => setDayIndex(index)} />
              ))}
            </ChipRow>
            <View style={ds.slots}>
              {day.slots.map((slot) => (
                <Chip key={slot} label={fmtTime(slot)} selected={slot === picked} onPress={() => setPicked(slot)} />
              ))}
            </View>
          </>
          )
        : <DText variant='body' color='inkMuted'>{t('dsScheduleNone')}</DText>)}
      <FieldError message={tried && scheduled && !picked && day ? t('dsSchedulePickTime') : ''} />
      <Button variant='primary' size='lg' block label={t('apply')} disabled={scheduled && !day} onPress={apply} />
    </View>
  )
}

export const RunSheet = ({ areaTitle, runs, value, onApply, t }) => (
  <View style={ds.root}>
    <DText variant='h3'>{t('dsRunDelivery', { area: areaTitle })}</DText>
    {runs.length
      ? (
        <>
          <DText variant='caption' color='inkMuted'>{t('dsRunPick')}</DText>
          <View style={ds.slots}>
            {runs.map((run) => <Chip key={run} label={formatRunAt(run, t)} selected={run === value} onPress={() => onApply(run)} />)}
          </View>
        </>
        )
      : <DText variant='body' color='inkMuted'>{t('dsRunNone')}</DText>}
  </View>
)

const ds = StyleSheet.create({
  root: { gap: space[3], paddingTop: space[3] },
  row: { paddingHorizontal: 0 },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }
})
