import React from 'react'
import { DText, useDastras } from '../../ui/dastras'

export const FieldError = ({ message }) => {
  const { c } = useDastras()
  if (!message) return null
  return <DText variant='caption' style={{ color: c.danger }} accessibilityRole='alert' accessibilityLiveRegion='polite'>{message}</DText>
}
