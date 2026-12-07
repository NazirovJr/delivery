import React, { useEffect, useMemo, useState } from 'react'
import { Modal, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { useMutation } from '@apollo/client'
import { useTranslation } from 'react-i18next'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { Button, Card, Chip, ChipRow, DText, IconButton, SheetRibbon, radius, space, type, useDastras } from '../../ui/dastras'
import { createSupportTicket } from '../../apollo/mutations'

const SupportTicketModal = ({ visible, onClose, onCreated, onOpenExistingTicket, existingOpenTicket, userName, userEmail }) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const [reason, setReason] = useState('order related')
  const [orderId, setOrderId] = useState('')
  const [ticketTitle, setTicketTitle] = useState('')
  const [description, setDescription] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [inlineNotice, setInlineNotice] = useState('')

  const isExistingOpenTicket = useMemo(() => ['open', 'inProgress'].includes(existingOpenTicket?.status), [existingOpenTicket])

  const friendlyDuplicateMessage = `${t('support_chat_title')}: ${t('in_progress_status_label')}`

  const [submitTicket] = useMutation(createSupportTicket, {
    onCompleted: (data) => {
      setIsSubmitting(false)
      setInlineNotice('')
      FlashMessage({ message: t('support_ticket_created_successfully') })
      onCreated?.(data?.createSupportTicket)
      onClose?.()
      setReason('order related')
      setOrderId('')
      setTicketTitle('')
      setDescription('')
    },
    onError: (error) => {
      setIsSubmitting(false)
      const backendMessage = error?.graphQLErrors?.[0]?.message || error?.message || t('failed_to_create_support_ticket')
      const isDuplicateOpenTicket = /already.*open ticket|already have.*open ticket|open support chat|open ticket/i.test(backendMessage)

      if (isDuplicateOpenTicket) {
        setInlineNotice(friendlyDuplicateMessage)
        if (existingOpenTicket && isExistingOpenTicket) {
          onOpenExistingTicket?.(existingOpenTicket)
        }
        return
      }

      const translatedError = t('failed_to_create_support_ticket')
      setInlineNotice(translatedError)
      FlashMessage({
        message: translatedError,
        duration: 3000
      })
    }
  })

  useEffect(() => {
    if (!visible) return
    setReason('order related')
    setOrderId('')
    setTicketTitle('')
    setDescription('')
    setIsSubmitting(false)
    setInlineNotice('')
  }, [visible])

  const handleSubmit = () => {
    if (isSubmitting) return

    if (existingOpenTicket && isExistingOpenTicket) {
      onOpenExistingTicket?.(existingOpenTicket)
      onClose?.()
      return
    }

    if (!reason) {
      FlashMessage({ message: t('select_reason_for_inquiry') })
      return
    }

    if (reason === 'order related' && !orderId.trim()) {
      FlashMessage({ message: t('provide_order_idprovide_order_id') })
      return
    }

    if (reason === 'others' && !ticketTitle.trim()) {
      FlashMessage({ message: t('provide_title_for_inquiry') })
      return
    }

    if (!description.trim()) {
      FlashMessage({ message: t('provide_description_of_issue') })
      return
    }

    setIsSubmitting(true)

    const finalTicketTitle = reason === 'order related' ? `Order Issue - ${orderId.trim()}` : ticketTitle.trim()
    const ticketDescription = reason === 'order related' ? `Order ID: ${orderId.trim()}\n\n${description.trim()}` : description.trim()

    const ticketInput = {
      title: finalTicketTitle,
      description: ticketDescription,
      category: reason,
      userType: 'User'
    }

    if (reason === 'order related') {
      ticketInput.orderId = orderId.trim()
    } else {
      ticketInput.otherDetails = ticketTitle.trim()
    }

    submitTicket({
      variables: {
        ticketInput
      }
    })
  }

  const canSubmit = !!reason && !(reason === 'order related' && !orderId.trim()) && !(reason === 'others' && !ticketTitle.trim()) && !!description.trim() && !isSubmitting
  const inputStyle = [ds.input, { backgroundColor: c.surfaceSunken, color: c.ink, borderColor: c.line }]

  return (
    <Modal animationType='slide' transparent visible={visible} onRequestClose={onClose}>
      <Pressable style={ds.backdrop} onPress={onClose} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={ds.sheetWrap}>
        <View style={[ds.sheet, { backgroundColor: c.surfaceRaised }, shadow.float]}>
          <SheetRibbon />
          <View style={ds.header}>
            <View style={{ flex: 1 }}>
              <DText variant='h2'>{t('support_modal_title')}</DText>
              <DText variant='caption' color='inkMuted'>{t('support_team_available_message')}</DText>
            </View>
            <IconButton icon='close' variant='ghost' label={t('dsBack')} onPress={onClose} />
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={ds.body} keyboardShouldPersistTaps='handled'>
            {inlineNotice
              ? (
              <Card style={{ backgroundColor: c.saffronSoft }}>
                <DText variant='bodyStrong'>{inlineNotice}</DText>
              </Card>
                )
              : null}

            <View>
              <DText variant='bodyStrong'>{`${t('hi_label')} ${userName || ''}`}</DText>
              {userEmail ? <DText variant='caption' color='inkMuted'>{`${t('email_label')}: ${userEmail}`}</DText> : null}
            </View>

            <DText variant='h3'>{t('whats_your_issue_about_label')}</DText>
            <ChipRow>
              {[
                { key: 'order related', label: t('order_related_label') },
                { key: 'others', label: t('others_label') }
              ].map((item) => (
                <Chip
                  key={item.key}
                  label={item.label}
                  selected={reason === item.key}
                  onPress={() => {
                    setReason(item.key)
                    if (item.key !== 'order related') {
                      setOrderId('')
                    }
                  }}
                />
              ))}
            </ChipRow>

            {reason === 'order related'
              ? (
              <View style={ds.field}>
                <DText variant='bodyStrong'>{t('order_id_label')}</DText>
                <TextInput value={orderId} onChangeText={setOrderId} placeholder={t('enter_order_id_placeholder')} placeholderTextColor={c.inkMuted} style={inputStyle} />
              </View>
                )
              : (
              <View style={ds.field}>
                <DText variant='bodyStrong'>{t('title_label')}</DText>
                <TextInput value={ticketTitle} onChangeText={setTicketTitle} placeholder={t('enter_title_for_inquiry_placeholder')} placeholderTextColor={c.inkMuted} style={inputStyle} />
              </View>
                )}

            <View style={ds.field}>
              <DText variant='bodyStrong'>{t('tell_us_more_about_issue_label')}</DText>
              <TextInput
                value={description}
                onChangeText={setDescription}
                placeholder={t('describe_issue_in_detail_placeholder')}
                placeholderTextColor={c.inkMuted}
                style={[...inputStyle, ds.textArea]}
                multiline
                textAlignVertical='top'
              />
            </View>
          </ScrollView>

          <View style={[ds.footer, { borderTopColor: c.line }]}>
            <Button variant='primary' size='lg' block label={t('send_button')} loading={isSubmitting} disabled={!canSubmit} onPress={handleSubmit} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

const ds = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(12, 26, 79, 0.55)' },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '92%', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4], paddingTop: space[6], paddingBottom: space[3] },
  body: { paddingHorizontal: space[4], paddingBottom: space[6], gap: space[4] },
  field: { gap: space[2] },
  input: { minHeight: 48, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space[3], paddingVertical: space[3], ...type.body },
  textArea: { minHeight: 120 },
  footer: { padding: space[4], borderTopWidth: StyleSheet.hairlineWidth }
})

export default React.memo(SupportTicketModal)
