import React, { useContext } from 'react'
import { requireOptionalNativeModule } from 'expo'
import ConfigurationContext from '../../context/Configuration'

// Builds installed before expo-audio do not have the native module: the field is simply not there
const Recorder = requireOptionalNativeModule('ExpoAudio') ? require('./Recorder').default : null

export default function VoiceNote(props) {
  const configuration = useContext(ConfigurationContext)
  if (!Recorder || !configuration?.voiceLandmarkEnabled) return null
  return <Recorder {...props} />
}
