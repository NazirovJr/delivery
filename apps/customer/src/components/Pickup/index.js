import React, { useEffect, useState } from 'react'
import { View, Platform, StyleSheet } from 'react-native'
import DatePicker, {
  DateTimePickerAndroid
} from '@react-native-community/datetimepicker'
import { DText, Icon, Press, space, useDastras } from '../../ui/dastras'

const formatPickupDate = (value) => {
  const date = value ? new Date(value) : null

  if (!date || Number.isNaN(date.getTime())) return ''

  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = date.getDate()
  const year = date.getFullYear()
  const time = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  }).format(date).toLowerCase()

  return `${month}-${day}-${year}, ${time}`
}

function PickUp(props) {
  const { c } = useDastras()
  const [isPickUp] = useState(props?.isPickedUp)
  const currentDate = new Date().getTime() + (props?.minimumTime * 60000 || 0)
  const textColor = props?.pickupTextColor || c.ink

  const datePickerOptions = {
    // Note that on Android, minimumDate only works for date mode because TimePicker does not support this.
    minimumDate: new Date(currentDate),
    mode: 'time',
    display: 'spinner',
    value: props?.orderDate,
    onChange: (event, date) => {
      if (date && new Date(date) >= new Date(currentDate)) {
        props?.setOrderDate(date)
      }
    },
    textColor
  }

  useEffect(() => {
    props?.setIsPickedUp(isPickUp)
  }, [isPickUp])

  const onEditPress = () => {
    if (Platform.OS === 'android') DateTimePickerAndroid.open(datePickerOptions)
  }

  return (
    <View style={ds.root}>
      <Press disabled={Platform.OS === 'ios'} onPress={onEditPress} style={ds.dateRow}>
        <DText variant={Platform.OS === 'android' ? 'h2' : 'bodyStrong'} style={{ color: textColor }}>
          {formatPickupDate(props?.orderDate)}
        </DText>
        {Platform.OS === 'android' && <Icon name='edit' size={22} color={textColor} />}
      </Press>
      <View>
        {Platform.OS === 'ios' && <DatePicker {...datePickerOptions} />}
      </View>
    </View>
  )
}

const ds = StyleSheet.create({
  root: { paddingTop: space[5] },
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2], paddingVertical: space[4] }
})

export default PickUp
