import React, { useContext } from 'react'
import { View, Modal, FlatList, StyleSheet, Pressable } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { LocationContext } from '../../context/Location'
import { DText, IconButton, OptionRow, SheetRibbon, Spinner, radius, space, useDastras } from '../../ui/dastras'

// City picker sheet. Legacy `theme` prop is accepted by callers but no longer used.
const ModalDropdown = ({ visible, onItemPress, onClose }) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()
  const { cities, loading, isConnected } = useContext(LocationContext)

  const renderItem = ({ item }) => (
    <OptionRow
      icon='pin'
      title={item.name}
      hideControl
      onPress={() => onItemPress({ name: item.name, latitude: item.latitude, longitude: item.longitude })}
    />
  )

  return (
    <Modal visible={visible} animationType='slide' onRequestClose={onClose} transparent statusBarTranslucent>
      <Pressable style={ds.overlay} onPress={onClose} accessibilityLabel={t('dsBack')} />
      <View style={[ds.sheet, shadow.float, { backgroundColor: c.surfaceRaised, paddingBottom: Math.max(insets.bottom, space[4]) }]}>
        <SheetRibbon />
        <View style={ds.header}>
          <DText variant='h2' style={{ flex: 1 }}>{t('exploreCities')}</DText>
          <IconButton icon='close' variant='ghost' label={t('dsBack')} onPress={onClose} />
        </View>
        {!isConnected && <DText variant='body' color='inkMuted' style={ds.state}>{t('dsLocOffline')}</DText>}
        {isConnected && loading && <View style={ds.state}><Spinner /></View>}
        {isConnected && !loading && (
          <FlatList
            data={cities}
            renderItem={renderItem}
            keyExtractor={(item) => item.id.toString()}
            contentContainerStyle={ds.list}
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>
    </Modal>
  )
}

const ds = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(12, 26, 79, 0.55)' },
  sheet: { maxHeight: '60%', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: space[4] },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4], paddingBottom: space[3] },
  list: { paddingHorizontal: space[4], paddingBottom: space[2], gap: space[2] },
  state: { padding: space[6], alignItems: 'center' }
})

export default ModalDropdown
