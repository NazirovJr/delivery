import React, { useState } from 'react'
import { Platform, StatusBar, StyleSheet, View } from 'react-native'
import { GiftedChat, Bubble, Send, InputToolbar } from 'react-native-gifted-chat'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { ChatTime } from '@dastras/core'
import { useChatScreen } from './useChatScreen'
import { FieldError } from '../../components/Checkout/FieldError'
import { AppBar, DText, IconButton, Icon, Press, formatPrice, radius, space, type, useDastras } from '../../ui/dastras'

const ChatScreen = ({ navigation, route }) => {
  const insets = useSafeAreaInsets()
  const { t } = useTranslation()
  const { c, scheme } = useDastras()

  const { messages, onSend, onRetry, inputMessage, setInputMessage, profile, orderNo, total, onCall, canCall } = useChatScreen({ navigation, route })

  const [emptyTried, setEmptyTried] = useState(false)

  const renderInputToolbar = (props) => (
    <InputToolbar
      {...props}
      containerStyle={[ds.toolbar, { backgroundColor: c.surface, borderTopColor: c.line }]}
      primaryStyle={{ alignItems: 'center' }}
    />
  )

  const renderSend = (props) => {
    const empty = !inputMessage || inputMessage.trim().length === 0
    return (
      <Send {...props} sendButtonProps={{ ...props, accessibilityRole: 'button', accessibilityLabel: t('send_button'), onPress: () => (empty ? setEmptyTried(true) : onSend()) }}>
        <View style={[ds.send, { backgroundColor: c.saffron, opacity: empty ? 0.4 : 1 }]}>
          <Icon name='chevron-right' size={24} strokeWidth={2.4} color={c.onSaffron} />
        </View>
      </Send>
    )
  }

  const renderStatus = (message) => {
    if (message.status === 'sending') return <DText variant='caption' color='inkMuted' align='right'>{t('dsChatSending')}</DText>
    if (message.status !== 'failed') return null
    return (
      <Press accessibilityRole='button' onPress={() => onRetry(message)} style={ds.failed}>
        <DText variant='caption' color='danger' align='right'>{t('dsChatNotSent')}</DText>
      </Press>
    )
  }

  const renderBubble = (props) => (
    <View>
      {props.position === 'left' && (
        <DText variant='caption' color='inkMuted' style={ds.name}>
          {props.currentMessage.user.name}
        </DText>
      )}
      <Bubble
        {...props}
        renderUsername={null}
        wrapperStyle={{
          right: { backgroundColor: c.blue, borderRadius: radius.md },
          left: { backgroundColor: c.surfaceSunken, borderRadius: radius.md }
        }}
        textStyle={{
          right: { ...type.body, color: c.onBlue },
          left: { ...type.body, color: c.ink }
        }}
      />
      {renderStatus(props.currentMessage)}
    </View>
  )

  const renderTime = (props) => (
    <ChatTime {...props} timeTextStyle={{ left: { ...type.caption, color: c.inkMuted }, right: { ...type.caption, color: c.onBlue } }} />
  )

  return (
    <View style={[ds.root, { backgroundColor: c.surface, paddingTop: insets.top }]}>
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar
        title={t('contactYourRider')}
        onBack={() => navigation.goBack()}
        backLabel={t('dsBack')}
        actions={canCall ? <IconButton icon='phone' label={t('dsRCallCourier')} onPress={onCall} /> : undefined}
      />
      <View style={[ds.order, { borderColor: c.line }]}>
        <View style={ds.orderNo}>
          <DText variant='label'>{t('OrderNo')}</DText>
          <View style={[ds.orderPill, { backgroundColor: c.surfaceSunken }]}>
            <DText variant='caption'>{orderNo}</DText>
          </View>
        </View>
        {total != null && <DText variant='label'>{formatPrice(total)}</DText>}
      </View>

      <View style={ds.root}>
        <GiftedChat
          messages={messages}
          user={{ _id: profile?._id }}
          alwaysShowSend
          renderBubble={renderBubble}
          renderSend={renderSend}
          renderChatFooter={() => emptyTried && !inputMessage?.trim() && <View style={ds.emptyHint}><FieldError message={t('dsChatEmpty')} /></View>}
          scrollToBottom
          scrollToBottomComponent={() => <Icon name='chevron-down' size={22} color={c.blue} />}
          renderAvatar={null}
          renderChatEmpty={() => <View />}
          inverted={Platform.OS !== 'web' || messages.length === 0}
          placeholder={t('replyRider')}
          // GiftedChat lifts the toolbar above the keyboard itself on both platforms.
          isKeyboardInternallyHandled
          keyboardShouldPersistTaps='handled'
          bottomOffset={insets.bottom}
          textInputProps={{
            style: [ds.input, { backgroundColor: c.surfaceSunken, color: c.ink, borderColor: c.line }],
            placeholderTextColor: c.inkMuted,
            autoFocus: true
          }}
          renderTime={renderTime}
          dateFormat='DD.MM.YYYY'
          dateFormatCalendar={{ sameDay: `[${t('dsToday')}]` }}
          renderInputToolbar={renderInputToolbar}
          text={inputMessage}
          onInputTextChanged={(value) => { setInputMessage(value); if (value) setEmptyTried(false) }}
          messagesContainerStyle={{ paddingBottom: space[4] + insets.bottom }}
        />
      </View>
    </View>
  )
}

const ds = StyleSheet.create({
  root: { flex: 1 },
  order: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[4], paddingVertical: space[3], borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  orderNo: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  orderPill: { paddingHorizontal: space[3], paddingVertical: space[1], borderRadius: radius.pill },
  name: { paddingLeft: space[2], marginBottom: 2 },
  emptyHint: { paddingHorizontal: space[4], paddingBottom: space[1] },
  failed: { minHeight: 48, justifyContent: 'center' },
  toolbar: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: space[2], paddingHorizontal: space[2] },
  send: { width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginHorizontal: space[1] },
  input: { flex: 1, minHeight: 48, maxHeight: 110, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space[3], paddingVertical: space[2], marginLeft: 0, ...type.body }
})

export default ChatScreen
