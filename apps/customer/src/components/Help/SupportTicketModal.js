import React, { useEffect, useMemo, useState } from 'react'
import { Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMutation } from '@apollo/client'
import { useTranslation } from 'react-i18next'
import { fmtDate } from '@dastras/core'
import { DText, Button, IconButton, KeyboardAvoid, OptionRow, SheetRibbon, formatPrice, radius, space, type, useDastras } from '../../ui/dastras'
import { createSupportTicket } from '../../apollo/mutations'
import { errandTitle, isErrand } from '../../utils/errand'
import { errorText } from '../../utils/errorText'
import useScrollToError from '../../ui/hooks/useScrollToError'
import { FieldError } from '../Checkout/FieldError'

const NOT_ABOUT_ORDER = 'none'
const SHOWN_ORDERS = 3

// A question to the office: tap the order it is about, say what happened
const SupportTicketModal = ({ visible, onClose, onCreated, order, orders }) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const insets = useSafeAreaInsets()
  const [about, setAbout] = useState(null)
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const [tried, setTried] = useState(false)
  const { scrollRef, mark, inputRef, scrollToError } = useScrollToError()

  const choices = useMemo(() => {
    const recent = (orders ?? []).filter((item) => item?.orderId && item.orderId !== order?.orderId)
    return [...(order?.orderId ? [order] : []), ...recent].slice(0, SHOWN_ORDERS)
  }, [order, orders])

  const [submit, { loading }] = useMutation(createSupportTicket, {
    onCompleted: (data) => {
      onClose()
      setText('')
      onCreated(data?.createSupportTicket)
    },
    onError: (e) => setError(errorText(e, t))
  })

  useEffect(() => {
    if (!visible) return
    setError(null)
    setTried(false)
    setAbout(order?.orderId ?? null)
  }, [visible, order?.orderId])

  // In the order of the screen
  const missing = {
    about: choices.length > 0 && !about && t('dsSupportChooseOrder'),
    text: !text.trim() && t('provide_description_of_issue')
  }
  const errorOf = (key) => (tried ? missing[key] || '' : '')

  const send = () => {
    const words = text.trim()
    const first = Object.keys(missing).find((key) => missing[key])
    setError(null)
    if (first) {
      setTried(true)
      scrollToError(first)
      return
    }
    const orderId = about && about !== NOT_ABOUT_ORDER ? about : null
    submit({
      variables: {
        ticketInput: {
          title: orderId ? `Order Issue - ${orderId}` : words.slice(0, 80),
          description: words,
          category: orderId ? 'order related' : 'others',
          userType: 'User',
          ...(orderId ? { orderId } : {})
        }
      }
    })
  }

  return (
    <Modal animationType='slide' transparent visible={visible} onRequestClose={onClose}>
      <Pressable style={ds.backdrop} onPress={onClose} />
      <KeyboardAvoid behavior='padding' style={ds.sheetWrap} pointerEvents='box-none'>
        <View style={[ds.sheet, { backgroundColor: c.surfaceRaised }, shadow.float]}>
          <SheetRibbon />
          <View style={ds.header}>
            <DText variant='h2' style={{ flex: 1 }}>{t('support_modal_title')}</DText>
            <IconButton icon='close' variant='ghost' label={t('dsClose')} onPress={onClose} />
          </View>

          <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} contentContainerStyle={ds.body} keyboardShouldPersistTaps='handled'>
            {choices.length > 0 && (
              <View style={ds.field} onLayout={mark('about')}>
                <DText variant='bodyStrong'>{t('whats_your_issue_about_label')}</DText>
                {choices.map((item) => (
                  <OptionRow
                    key={item.orderId}
                    title={isErrand(item) ? errandTitle(item, t) : item.restaurant?.name || t('OrderNo')}
                    sub={[item.orderId, fmtDate(item.createdAt), item.orderAmount != null && formatPrice(item.orderAmount)].filter(Boolean).join(' · ')}
                    checked={about === item.orderId}
                    onPress={() => setAbout(item.orderId)}
                  />
                ))}
                <OptionRow title={t('others_label')} checked={about === NOT_ABOUT_ORDER} onPress={() => setAbout(NOT_ABOUT_ORDER)} />
                <FieldError message={errorOf('about')} />
              </View>
            )}
            <View style={ds.field} onLayout={mark('text')}>
              <DText variant='bodyStrong'>{t('tell_us_more_about_issue_label')}</DText>
              <TextInput
                ref={inputRef('text')}
                value={text}
                onChangeText={setText}
                accessibilityLabel={t('tell_us_more_about_issue_label')}
                placeholder={t('describe_issue_in_detail_placeholder')}
                placeholderTextColor={c.inkMuted}
                style={[ds.input, { backgroundColor: c.surfaceSunken, color: c.ink, borderColor: errorOf('text') ? c.danger : c.line }]}
                multiline
                maxLength={2000}
                textAlignVertical='top'
              />
              <FieldError message={errorOf('text')} />
            </View>
          </ScrollView>

          <View style={[ds.footer, { borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, space[4]) }]}>
            <FieldError message={error} />
            <Button variant='primary' size='lg' block label={t('send_button')} loading={loading} disabled={loading} onPress={send} />
          </View>
        </View>
      </KeyboardAvoid>
    </Modal>
  )
}

const ds = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(12, 26, 79, 0.55)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '92%', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4], paddingTop: space[6], paddingBottom: space[3] },
  body: { paddingHorizontal: space[4], paddingBottom: space[4], gap: space[5] },
  field: { gap: space[2] },
  input: { minHeight: 120, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space[3], paddingVertical: space[3], ...type.body },
  footer: { paddingHorizontal: space[4], paddingTop: space[3], gap: space[2], borderTopWidth: StyleSheet.hairlineWidth }
})

export default React.memo(SupportTicketModal)
