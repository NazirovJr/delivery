import React, { useEffect, useRef, useState } from 'react'
import { Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useMutation, useQuery } from '@apollo/client'
import { useTranslation } from 'react-i18next'
import { fmtDateTime } from '@dastras/core'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { DText, Icon, IconButton, KeyboardAvoid, Press, SheetRibbon, Spinner, radius, space, type, useDastras } from '../../ui/dastras'
import { GET_SINGLE_SUPPORT_TICKET, GET_TICKET_MESSAGES } from '../../apollo/queries'
import { createTicketMessage } from '../../apollo/mutations'
import { repeatsTitle, ticketText, ticketTitle } from '../../utils/supportTicket'
import { FieldError } from '../Checkout/FieldError'

const SupportChatModal = ({ visible, ticket, onClose }) => {
  const { t } = useTranslation()
  const { c, shadow } = useDastras()
  const [message, setMessage] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [allowBackdropClose, setAllowBackdropClose] = useState(false)
  const scrollRef = useRef(null)
  const inputRef = useRef(null)
  const [emptyTried, setEmptyTried] = useState(false)
  const insets = useSafeAreaInsets()

  const ticketId = ticket?._id

  const {
    data: ticketDetailsData,
    loading: ticketLoading,
    refetch: refetchTicket
  } = useQuery(GET_SINGLE_SUPPORT_TICKET, {
    variables: { ticketId },
    skip: !visible || !ticketId,
    fetchPolicy: 'network-only'
  })

  const {
    data,
    loading: messagesLoading,
    refetch: refetchMessages
  } = useQuery(GET_TICKET_MESSAGES, {
    variables: {
      input: {
        ticket: ticketId,
        page: 1,
        limit: 50
      }
    },
    skip: !visible || !ticketId,
    fetchPolicy: 'network-only',
    pollInterval: visible ? 3000 : 0,
    onError: () => {
      FlashMessage({
        message: t('failed_to_load_messages'),
        duration: 3000
      })
    }
  })

  const [sendMessage] = useMutation(createTicketMessage, {
    onCompleted: () => {
      setMessage('')
      setIsSending(false)
      refetchMessages()
    },
    onError: () => {
      setIsSending(false)
      FlashMessage({
        message: t('failed_to_send_message'),
        duration: 3000
      })
    }
  })

  useEffect(() => {
    if (!visible || !ticketId) return
    refetchTicket?.()
    refetchMessages?.()
  }, [visible, ticketId, refetchMessages, refetchTicket])

  useEffect(() => {
    if (!visible) {
      setMessage('')
      setEmptyTried(false)
      setIsSending(false)
      setAllowBackdropClose(false)
      return
    }

    setAllowBackdropClose(false)
    const timer = setTimeout(() => {
      setAllowBackdropClose(true)
    }, 250)

    return () => clearTimeout(timer)
  }, [visible])

  useEffect(() => {
    if (!visible) return
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd?.({ animated: true })
    })
  }, [visible, data?.getTicketMessages?.messages?.length, message])

  const ticketData = ticketDetailsData?.getSingleSupportTicket || ticket
  const ticketDescription = ticketData?.description?.trim()

  const orderedMessages = (data?.getTicketMessages?.messages || [])
    .filter((msg) => msg?.content?.trim() !== ticketDescription)
    .slice()
    .reverse()
  const isClosed = ['closed', 'Closed'].includes(ticketData?.status)

  const handleSend = () => {
    if (isSending || !ticketId) return
    if (!message.trim()) {
      setEmptyTried(true)
      inputRef.current?.focus()
      return
    }
    setIsSending(true)
    sendMessage({
      variables: {
        messageInput: {
          content: message.trim(),
          ticket: ticketId
        }
      }
    })
  }

  const handleClose = () => {
    Keyboard.dismiss()
    onClose()
  }

  if (!visible) return null

  return (
    <Modal animationType='slide' transparent visible={visible} statusBarTranslucent presentationStyle='overFullScreen' onRequestClose={handleClose}>
      <View style={ds.modalRoot}>
        <Pressable style={ds.backdrop} onPress={allowBackdropClose ? handleClose : undefined} />
        <KeyboardAvoid behavior='padding' keyboardVerticalOffset={Platform.OS === 'ios' ? space[3] : 0} style={ds.sheetWrap}>
          <View style={[ds.sheet, { backgroundColor: c.surfaceRaised }, shadow.float]}>
            <SheetRibbon />
            <View style={ds.header}>
              <View style={{ flex: 1 }}>
                <DText variant='h2' numberOfLines={2}>
                  {ticketData?.title ? ticketTitle(ticketData.title, t) : t('support_chat_title')}
                </DText>
                <DText variant='caption' color='inkMuted'>
                  {ticketData?.status === 'inProgress' ? t('in_progress_status_label') : ticketData?.status === 'closed' ? t('Closed') : t('Open')}
                </DText>
              </View>
              <IconButton icon='close' variant='ghost' label={t('dsBack')} onPress={handleClose} />
            </View>

            {ticketData?.description
              ? (
              <View style={[ds.ticketMeta, { backgroundColor: c.surfaceSunken }]}>
                {!repeatsTitle(ticketData) && <DText variant='caption' color='inkMuted'>{ticketText(ticketData.description)}</DText>}
                <DText variant='caption' color='inkMuted'>{fmtDateTime(ticketData.createdAt)}</DText>
              </View>
                )
              : null}

            <View style={ds.messagesWrap}>
              {ticketLoading || messagesLoading
                ? (
                <View style={ds.center}>
                  <Spinner />
                </View>
                  )
                : orderedMessages.length > 0
                  ? (
                <ScrollView
                  ref={scrollRef}
                  style={ds.messagesScroll}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={ds.messagesContent}
                  keyboardShouldPersistTaps='handled'
                  keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                  nestedScrollEnabled
                  onContentSizeChange={() => {
                    scrollRef.current?.scrollToEnd?.({ animated: true })
                  }}
                >
                  {orderedMessages.map((msg) => {
                    const isUserMessage = String(msg.senderType || '').toLowerCase() === 'user'
                    return (
                      <View
                        key={msg._id}
                        style={[ds.bubble, isUserMessage ? { alignSelf: 'flex-end', backgroundColor: c.blue } : { alignSelf: 'flex-start', backgroundColor: c.surfaceSunken }]}
                      >
                        <DText variant='body' color={isUserMessage ? 'onBlue' : 'ink'}>{msg.content}</DText>
                        <DText variant='caption' color={isUserMessage ? 'onBlue' : 'inkMuted'} style={ds.time}>{fmtDateTime(msg.createdAt)}</DText>
                      </View>
                    )
                  })}
                </ScrollView>
                    )
                  : (
                <View style={[ds.center, { paddingHorizontal: space[5], gap: space[2] }]}>
                  <Icon name='chat' size={42} color={c.blue} />
                  <DText variant='h3'>{t('no_messages_yet')}</DText>
                  <DText variant='caption' color='inkMuted' align='center'>{t('support_team_available_message')}</DText>
                </View>
                    )}
            </View>

            <View style={[ds.footer, { borderTopColor: c.line, paddingBottom: space[3] + insets.bottom }]}>
              {isClosed
                ? (
                <DText variant='caption' color='inkMuted' align='center' style={{ paddingVertical: space[2] }}>
                  {t('ticket_closed_cannot_send')}
                </DText>
                  )
                : (
                <View style={{ gap: space[1] }}>
                <FieldError message={emptyTried && !message.trim() ? t('dsChatEmpty') : ''} />
                <View style={ds.inputRow}>
                  <TextInput
                    ref={inputRef}
                    value={message}
                    onChangeText={(value) => { setMessage(value); setEmptyTried(false) }}
                    placeholder={t('type_your_message_here_placeholder')}
                    placeholderTextColor={c.inkMuted}
                    multiline
                    scrollEnabled
                    textAlignVertical='top'
                    onFocus={() => {
                      requestAnimationFrame(() => {
                        scrollRef.current?.scrollToEnd?.({ animated: true })
                      })
                    }}
                    style={[ds.input, { backgroundColor: c.surfaceSunken, color: c.ink, borderColor: c.line }]}
                  />
                  <Press
                    accessibilityRole='button'
                    accessibilityLabel={t('send_button')}
                    onPress={handleSend}
                    disabled={isSending}
                    style={[ds.send, { backgroundColor: c.saffron, opacity: !message.trim() || isSending ? 0.4 : 1 }]}
                  >
                    {isSending ? <Spinner size='small' /> : <Icon name='chevron-right' size={24} strokeWidth={2.4} color={c.onSaffron} />}
                  </Press>
                </View>
                </View>
                  )}
            </View>
          </View>
        </KeyboardAvoid>
      </View>
    </Modal>
  )
}

const ds = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(12, 26, 79, 0.55)' },
  modalRoot: { flex: 1 },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: { height: '92%', width: '100%', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[4], paddingTop: space[6], paddingBottom: space[3] },
  ticketMeta: { paddingHorizontal: space[4], paddingVertical: space[3], gap: 2 },
  messagesWrap: { flex: 1 },
  messagesScroll: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  messagesContent: { padding: space[4], paddingBottom: space[6], gap: space[2], flexGrow: 1 },
  bubble: { maxWidth: '82%', borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2] },
  time: { marginTop: 2, textAlign: 'right', opacity: 0.75 },
  footer: { padding: space[3], borderTopWidth: StyleSheet.hairlineWidth },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2] },
  input: { flex: 1, minHeight: 48, maxHeight: 110, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space[3], paddingVertical: space[3], ...type.body },
  send: { width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' }
})

export default React.memo(SupportChatModal)
