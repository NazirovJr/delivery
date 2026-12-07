import React, { useContext } from 'react'
import { Image, Platform, StatusBar, StyleSheet, View } from 'react-native'
import { GiftedChat, Bubble, Send, InputToolbar, Actions, Time } from 'react-native-gifted-chat'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTranslation } from 'react-i18next'
import { useChatScreen } from './useChatScreen'
import ConfigurationContext from '../../context/Configuration'
import CachedImage from '../../components/CachedImage'
import { AppBar, DText, IconButton, Icon, Press, Spinner, radius, space, type, useDastras } from '../../ui/dastras'

const ChatScreen = ({ navigation, route }) => {
  const configuration = useContext(ConfigurationContext)
  const insets = useSafeAreaInsets()
  const { t } = useTranslation()
  const { c, scheme } = useDastras()

  const { messages, onSend, pickImage, uploading, image, setImage, inputMessage, setInputMessage, profile, orderNo, total, onCall } = useChatScreen({ navigation, route })

  const renderInputToolbar = (props) => (
    <InputToolbar
      {...props}
      containerStyle={[ds.toolbar, { backgroundColor: c.surface, borderTopColor: c.line }]}
      primaryStyle={{ alignItems: 'center' }}
    />
  )

  const renderActions = (props) => (
    <Actions
      {...props}
      containerStyle={ds.actions}
      icon={() => <Icon name='plus' size={22} color={c.ink} />}
      // Open the gallery directly: GiftedChat's ActionSheet needs a provider the app doesn't mount.
      onPressActionButton={pickImage}
    />
  )

  const renderAccessory = () => (
    <View style={ds.accessoryRow}>
      {image.map((item) => (
        <View key={item} style={ds.accessory}>
          <Image source={{ uri: item }} style={ds.accessoryImg} />
          <Press
            accessibilityRole='button'
            accessibilityLabel={t('dsClose')}
            onPress={() => setImage(image.filter((i) => i !== item))}
            style={[ds.accessoryClose, { backgroundColor: c.surfaceRaised, borderColor: c.line }]}
          >
            <Icon name='close' size={12} color={c.ink} />
          </Press>
        </View>
      ))}
    </View>
  )

  const renderSend = (props) => {
    const empty = !inputMessage || inputMessage.trim().length === 0
    return (
      <Send {...props} sendButtonProps={{ ...props, accessibilityLabel: t('send_button'), onPress: () => !empty && onSend() }}>
        <View style={[ds.send, { backgroundColor: c.saffron, opacity: empty ? 0.4 : 1 }]}>
          <Icon name='chevron-right' size={24} strokeWidth={2.4} color={c.onSaffron} />
        </View>
      </Send>
    )
  }

  const renderMessageImage = (props) => {
    const uri = props?.currentMessage?.localImage || props?.currentMessage?.image
    if (!uri) return null
    return <CachedImage source={{ uri }} resizeMode='cover' style={ds.msgImage} />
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
    </View>
  )

  const renderTime = (props) => (
    <Time {...props} timeTextStyle={{ left: { ...type.caption, color: c.inkMuted }, right: { ...type.caption, color: c.onBlue } }} />
  )

  return (
    <View style={[ds.root, { backgroundColor: c.surface, paddingTop: insets.top }]}>
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      <AppBar
        title={t('contactYourRider')}
        onBack={() => navigation.goBack()}
        backLabel={t('dsBack')}
        actions={<IconButton icon='phone' label={t('dsRCallCourier')} onPress={onCall} />}
      />
      <View style={[ds.order, { borderColor: c.line }]}>
        <View style={ds.orderNo}>
          <DText variant='label'>{t('OrderNo')}</DText>
          <View style={[ds.orderPill, { backgroundColor: c.surfaceSunken }]}>
            <DText variant='caption'>{orderNo}</DText>
          </View>
        </View>
        <DText variant='label'>
          {configuration.currencySymbol}
          {total}
        </DText>
      </View>

      <View style={ds.root}>
        <GiftedChat
          messages={messages}
          user={{ _id: profile?._id }}
          alwaysShowSend
          renderBubble={renderBubble}
          renderMessageImage={renderMessageImage}
          renderSend={renderSend}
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
          renderActions={renderActions}
          renderInputToolbar={renderInputToolbar}
          renderAccessory={image.length > 0 ? renderAccessory : null}
          renderChatFooter={() =>
            uploading
              ? (
              <View style={ds.uploading}>
                <Spinner size='small' />
                <DText variant='caption' color='inkMuted'>{t('uploadingImage')}</DText>
              </View>
                )
              : null
          }
          text={inputMessage}
          onInputTextChanged={setInputMessage}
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
  toolbar: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: space[2], paddingHorizontal: space[2] },
  actions: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginLeft: 0, marginBottom: 0 },
  send: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginHorizontal: space[1] },
  input: { flex: 1, minHeight: 44, maxHeight: 110, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space[3], paddingVertical: space[2], marginLeft: 0, ...type.body },
  msgImage: { width: 160, height: 160, borderRadius: radius.md, margin: 3 },
  accessoryRow: { flexDirection: 'row', paddingHorizontal: space[3], paddingTop: space[2] },
  accessory: { marginRight: space[2] },
  accessoryImg: { height: 48, width: 48, borderRadius: radius.sm },
  accessoryClose: { position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: radius.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  uploading: { flexDirection: 'row', alignItems: 'center', gap: space[2], padding: space[3] }
})

export default ChatScreen
