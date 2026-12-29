import React from 'react'
import { Image, StyleSheet, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { useTranslation } from 'react-i18next'
import { Button, Card, DText, OptionRow, formatPrice, radius, space } from '../../ui/dastras'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'

// Collapsible "pay by transfer" details; renders nothing unless the server enabled transfers.
// The screen holds `open`: the cash row next to it must look unselected meanwhile.
const TransferPayment = ({ configuration, amount, deliveryOnly, open, onToggle, style }) => {
  const { t } = useTranslation()
  if (!configuration?.transferEnabled) return null
  const { transferQr, transferAccount, transferRecipient, transferNote } = configuration
  const copy = async() => {
    await Clipboard.setStringAsync(transferAccount)
    FlashMessage({ message: t('dsCopied') })
  }

  return (
    <View style={style}>
      <OptionRow icon='cash' title={t('dsTransferTitle')} checked={open} hideControl onPress={onToggle} />
      {open && (
        <Card style={styles.card}>
          {!!transferQr && <Image source={{ uri: transferQr }} style={styles.qr} resizeMode='contain' accessibilityLabel='QR' />}
          {!!transferAccount && (
            <View style={styles.line}>
              <View style={styles.flex}>
                <DText variant='caption' color='inkMuted'>{t('dsTransferAccount')}</DText>
                <DText variant='h3' selectable>{transferAccount}</DText>
              </View>
              <Button variant='quiet' size='sm' label={t('dsTransferCopy')} onPress={copy} />
            </View>
          )}
          {!!transferRecipient && (
            <View>
              <DText variant='caption' color='inkMuted'>{t('dsTransferRecipient')}</DText>
              <DText variant='bodyStrong' selectable>{transferRecipient}</DText>
            </View>
          )}
          {amount != null && (
            <View>
              <DText variant='caption' color='inkMuted'>{t('dsTransferAmount')}</DText>
              <DText variant='price'>{formatPrice(amount)}</DText>
            </View>
          )}
          {deliveryOnly && <DText variant='bodyStrong'>{t('dsTransferDeliveryOnly')}</DText>}
          <DText>{t('dsTransferShow')}</DText>
          {!!transferNote && <DText variant='caption' color='inkMuted'>{transferNote}</DText>}
        </Card>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  card: { marginTop: space[3], gap: space[3] },
  qr: { width: 200, height: 200, alignSelf: 'center', borderRadius: radius.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 }
})

export default TransferPayment
