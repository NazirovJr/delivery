import React, { useEffect, useRef, useState } from 'react'
import { Keyboard, View } from 'react-native'
import { useTranslation } from 'react-i18next'
import { useApolloClient } from '@apollo/client'
import { AudioModule, AudioQuality, IOSOutputFormat, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio'
import { getAuthSession, logger } from '@dastras/core'
import { Button, DText, space } from '../../ui/dastras'
import { MAX_SECONDS, clock } from '../../utils/voiceNote'
const { getEnvironmentConfig } = require('../../../environment.config')

// Small mono AAC in .m4a, the only thing the server accepts: 30 seconds are about 120 KB
const RECORDING = {
  extension: '.m4a',
  sampleRate: 22050,
  numberOfChannels: 1,
  bitRate: 32000,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.MEDIUM },
  web: {}
}

export default function Recorder({ draft, savedUrl, onChange }) {
  const { t } = useTranslation()
  const client = useApolloClient()
  const recorder = useAudioRecorder(RECORDING)
  const { durationMillis } = useAudioRecorderState(recorder, 200)
  const player = useAudioPlayer(null)
  const { playing, didJustFinish } = useAudioPlayerStatus(player)
  const [recording, setRecording] = useState(false)
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState('')
  const before = useRef(null)
  const loaded = useRef(null)
  const source = draft?.removed ? null : draft?.uri || savedUrl

  const send = async (uri) => {
    setSending(true)
    setProblem('')
    try {
      const form = new FormData()
      form.append('file', { uri, name: 'note.m4a', type: 'audio/mp4' })
      const token = await getAuthSession(client).getAccessToken()
      const post = () => fetch(`${getEnvironmentConfig().SERVER_REST_URL}voice/upload`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form })
      // Android may pick a connection the server has just closed, and it never resends a file by itself
      const response = await post().catch(post)
      const body = await response.json().catch(() => null)
      if (!response.ok || !body?.voiceId) throw new Error(body?.error || `HTTP ${response.status}`)
      onChange({ uri, voiceId: body.voiceId })
    } catch (error) {
      logger.warn('VoiceNote: upload failed', error)
      setProblem('voiceSendFailed')
    } finally {
      setSending(false)
    }
  }

  const start = async () => {
    // It would cover the timer and the "Done" button
    Keyboard.dismiss()
    setProblem('')
    try {
      const { granted } = await AudioModule.requestRecordingPermissionsAsync()
      if (!granted) return setProblem('voiceNoMic')
      player.pause()
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
      await recorder.prepareToRecordAsync()
      recorder.record()
      before.current = draft
      setRecording(true)
      onChange({ ...draft, busy: true })
    } catch (error) {
      logger.error('VoiceNote: recording failed', error)
      setProblem('voiceFailed')
    }
  }

  const stop = async () => {
    setRecording(false)
    try {
      await recorder.stop()
      // Otherwise iOS keeps playing through the earpiece
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true })
      if (!recorder.uri) throw new Error('no file')
      onChange({ uri: recorder.uri })
      send(recorder.uri)
    } catch (error) {
      logger.error('VoiceNote: stop failed', error)
      onChange(before.current)
      setProblem('voiceFailed')
    }
  }

  useEffect(() => {
    if (recording && durationMillis >= MAX_SECONDS * 1000) stop()
  }, [recording, durationMillis])

  useEffect(() => {
    if (!didJustFinish) return
    player.pause()
    player.seekTo(0)
  }, [didJustFinish])

  const togglePlay = () => {
    if (playing) return player.pause()
    if (loaded.current !== source) {
      player.replace({ uri: source })
      loaded.current = source
    }
    player.play()
  }

  const remove = () => {
    player.pause()
    setProblem('')
    onChange({ removed: true })
  }

  return (
    <View style={{ gap: space[2] }}>
      {recording
        ? (
          <>
            <DText variant='bodyStrong' color='danger' accessibilityLiveRegion='polite'>{t('voiceRecording', { time: clock(durationMillis / 1000), max: clock(MAX_SECONDS) })}</DText>
            <Button variant='secondary' block label={t('voiceDone')} onPress={stop} />
          </>
          )
        : !source
            ? <Button variant='quiet' block label={t('voiceRecord')} onPress={start} />
            : (
              <>
                {!!draft?.voiceId && <DText variant='caption' color='inkMuted'>{t('voiceReady')}</DText>}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                  <Button variant='quiet' label={t(playing ? 'voiceStop' : 'voicePlay')} onPress={togglePlay} />
                  <Button variant='quiet' label={t('voiceAgain')} disabled={sending} onPress={start} />
                  <Button variant='ghost' label={t('voiceDelete')} disabled={sending} onPress={remove} />
                </View>
              </>
              )}
      {sending && <DText variant='caption' color='inkMuted'>{t('voiceSending')}</DText>}
      {!!problem && <DText variant='caption' color='danger'>{t(problem)}</DText>}
      {!recording && !sending && !!draft?.uri && !draft.voiceId && <Button variant='secondary' label={t('voiceRetry')} onPress={() => send(draft.uri)} />}
    </View>
  )
}
