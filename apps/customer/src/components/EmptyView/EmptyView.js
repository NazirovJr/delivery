import React from 'react'
import { View, StyleSheet } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { Button, DText, Icon, radius, space, useDastras } from '../../ui/dastras'

const EmptyView = ({ title, description, buttonText, navigateTo = 'Main' }) => {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const { c } = useDastras()
  return (
    <View style={ds.container}>
      <View style={[ds.tile, { backgroundColor: c.blueSoft }]}>
        <Icon name='bag' size={32} color={c.blue} />
      </View>
      <DText variant='h3' align='center'>{t(title)}</DText>
      <DText color='inkMuted' align='center'>{t(description)}</DText>
      <Button variant='primary' style={ds.button} label={t(buttonText)} onPress={() => navigation.navigate({ name: navigateTo, merge: true, pop: true })} />
    </View>
  )
}

const ds = StyleSheet.create({
  container: { alignItems: 'center', gap: space[3], paddingHorizontal: space[6], paddingTop: space[10] },
  tile: { width: 72, height: 72, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  button: { alignSelf: 'center' }
})

export default EmptyView
