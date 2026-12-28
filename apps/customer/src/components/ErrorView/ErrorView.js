import React, { useState } from 'react'
import { ScrollView, RefreshControl, View, StyleSheet } from 'react-native'
import { useTranslation } from 'react-i18next'
import { Button, DText, Icon, radius, space, useDastras } from '../../ui/dastras'
import { logger } from '@dastras/core'

const ErrorView = ({ refetchFunctions = [], errorMessage }) => {
  const { t } = useTranslation()
  const { c } = useDastras()
  const [refreshing, setRefreshing] = useState(false)

  const onRefresh = async() => {
    setRefreshing(true)
    try {
      await Promise.all(refetchFunctions.map((f) => f()))
    } catch (e) {
      logger.error('One or more queries failed', e)
    } finally {
      setRefreshing(false)
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: c.surface }}
      contentContainerStyle={ds.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[c.blue]} tintColor={c.blue} />}
    >
      <View style={[ds.tile, { backgroundColor: c.dangerSoft }]}>
        <Icon name='close' size={32} color={c.danger} />
      </View>
      <DText variant='h3' align='center'>{t(errorMessage ? 'somethingWentWrong' : 'dsNoConnection')}</DText>
      <DText color='inkMuted' align='center'>{errorMessage || t('checkInternet')}</DText>
      {refetchFunctions.length > 0 && <Button variant='primary' size='lg' label={t('dsTryAgain')} loading={refreshing} onPress={onRefresh} />}
    </ScrollView>
  )
}

const ds = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: space[3], padding: space[6] },
  tile: { width: 72, height: 72, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' }
})

export default ErrorView
