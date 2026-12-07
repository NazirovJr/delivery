import React, { useLayoutEffect } from 'react'
import { View, FlatList, StatusBar, StyleSheet } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import { AppBar, Card, DText, PhotoSlot, space, useDastras } from '../../ui/dastras'

const Collection = ({ navigation, route }) => {
  const { c, scheme } = useDastras()
  const data = route?.params?.data ?? []
  const collectionType = route?.params?.collectionType ?? 'default'
  const pageTitle = route?.params?.title || 'Browse Cuisines'
  const showHeader = route?.params?.showHeader ?? false
  const { t } = useTranslation()

  useLayoutEffect(() => {
    navigation.setOptions({ headerShown: false })
  }, [navigation])

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[]} />

  const renderEmptyState = () => (
    <Card style={ds.empty}>
      <DText variant='h3' align='center'>{t('dsNoCuisines')}</DText>
      <DText variant='body' color='inkMuted' align='center'>{t('dsNoCuisinesText')}</DText>
    </Card>
  )

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.surface }}>
      <StatusBar backgroundColor={c.surface} barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar title={showHeader ? t(pageTitle) : ''} onBack={() => navigation.goBack()} backLabel={t('dsBack')} />
      <FlatList
        numColumns={2}
        data={data ?? []}
        renderItem={({ item }) => (
          <View style={ds.cell}>
            <Card
              padded={false}
              style={{ overflow: 'hidden' }}
              onPress={() => {
                const selectedType = collectionType === 'Store' ? 'grocery' : 'restaurant'
                navigation.navigate('Menu', {
                  collectionType: collectionType,
                  collection: item?.name,
                  selectedType: selectedType,
                  queryType: selectedType
                })
              }}
            >
              <PhotoSlot uri={item?.image || null} ratio={4 / 3} rounded={false} icon='bowl' />
              <DText variant='bodyStrong' numberOfLines={2} style={{ padding: space[3] }}>{item.name}</DText>
            </Card>
          </View>
        )}
        keyExtractor={(item) => item?._id}
        contentContainerStyle={ds.list}
        showsVerticalScrollIndicator={false}
        columnWrapperStyle={ds.columns}
        ListEmptyComponent={renderEmptyState}
      />
    </SafeAreaView>
  )
}

const ds = StyleSheet.create({
  list: { padding: space[4], paddingTop: space[2], gap: space[3], flexGrow: 1 },
  columns: { gap: space[3] },
  cell: { flex: 1 / 2 },
  empty: { alignItems: 'center', gap: space[2] }
})

export default Collection
