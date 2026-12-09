import React, { useLayoutEffect } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { gql, useQuery } from '@apollo/client'
import { useTranslation } from 'react-i18next'
import { myComplaints } from '../../apollo/queries'
import { AppBar, Card, DText, Spinner, StatusPill, radius, space, useDastras } from '../../ui/dastras'

const MY_COMPLAINTS = gql`${myComplaints}`

const formatDay = (iso) => (iso ? new Date(iso).toLocaleDateString() : '')

function MyComplaints({ navigation }) {
  const { t } = useTranslation()
  const { c } = useDastras()
  const insets = useSafeAreaInsets()
  const { data, loading, refetch } = useQuery(MY_COMPLAINTS, { variables: { limit: 50, offset: 0 }, fetchPolicy: 'cache-and-network' })

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  const items = data?.myComplaints || []
  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
      <AppBar title={t('cmpMine')} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      {loading && !items.length ? <Spinner /> : (
        <FlatList
          data={items}
          keyExtractor={(item) => item._id}
          onRefresh={refetch}
          refreshing={loading}
          contentContainerStyle={[ds.list, { paddingBottom: Math.max(insets.bottom, space[4]) }]}
          ListEmptyComponent={<DText color='inkMuted' style={{ textAlign: 'center' }}>{t('cmpNone')}</DText>}
          renderItem={({ item }) => {
            const closed = item.status === 'closed'
            return (
              <Card style={{ gap: space[2] }}>
                <View style={ds.row}>
                  <View style={{ flex: 1 }}>
                    <DText variant='bodyStrong'>{`${t(`cmpAbout_${item.about}`)} · ${t(`cmpCat_${item.category}`)}`}</DText>
                    <DText variant='caption' color='inkMuted'>{[item.orderId && t('cmpOrder', { id: item.orderId }), formatDay(item.createdAt)].filter(Boolean).join(' · ')}</DText>
                  </View>
                  <StatusPill tone={closed ? 'blue' : 'saffron'} label={t(closed ? 'cmpStatusClosed' : 'cmpStatusOpen')} />
                </View>
                <DText variant='body'>{item.text}</DText>
                {!!item.resolution && (
                  <View style={[ds.resolution, { backgroundColor: c.surfaceSunken }]}>
                    <DText variant='caption' color='inkMuted'>{t('cmpResolution')}</DText>
                    <DText variant='body'>{item.resolution}</DText>
                  </View>
                )}
              </Card>
            )
          }}
        />
      )}
    </View>
  )
}

const ds = StyleSheet.create({
  list: { padding: space[4], gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  resolution: { borderRadius: radius.md, padding: space[3], gap: 2 }
})

export default MyComplaints
