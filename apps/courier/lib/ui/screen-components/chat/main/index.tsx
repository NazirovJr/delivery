/* eslint-disable @typescript-eslint/no-explicit-any */
// Core
import {
  ActivityIndicator,
  Keyboard,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import { ChatTime } from "@dastras/core";
import { useEffect, useRef } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Gifted Chat
import { useChatScreen } from "@/lib/hooks/useChat";
import { DText, Icon, IconButton, radius, space, type, useDastras } from "@/lib/ui/dastras";
import { useTranslation } from "react-i18next";
import {
  Actions,
  Bubble,
  Composer,
  GiftedChat,
  InputToolbar,
} from "react-native-gifted-chat";

export default function ChatMain() {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const messageContainerRef = useRef<any>(null);
  const isAndroid = Platform.OS === "android";
  const isIOS = Platform.OS === "ios";
  const {
    messages,
    onSend,
    pickImage,
    supportsImageMessages,
    uploading,
    inputMessage,
    setInputMessage,
    profile,
  } = useChatScreen();

  useEffect(() => {
    if (!messages?.length) return;

    requestAnimationFrame(() => {
      messageContainerRef.current?.scrollToOffset?.({
        offset: 0,
        animated: true,
      });
    });
  }, [messages]);

  useEffect(() => {
    if (!isAndroid) return;

    const scrollToLatestMessage = () => {
      requestAnimationFrame(() => {
        messageContainerRef.current?.scrollToOffset?.({
          offset: 0,
          animated: true,
        });
      });
    };

    const showSubscription = Keyboard.addListener(
      "keyboardDidShow",
      scrollToLatestMessage,
    );
    const hideSubscription = Keyboard.addListener(
      "keyboardDidHide",
      scrollToLatestMessage,
    );

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, [isAndroid]);

  const renderSend = () => (
    <IconButton
      icon="chat"
      label={t("Send")}
      variant="blue"
      style={styles.sendButton}
      onPress={() => {
        if (inputMessage?.trim()) {
          onSend();
        }
      }}
    />
  );

  const renderActions = (props: any) => (
    <Actions
      {...props}
      containerStyle={[
        styles.actionButton,
        { backgroundColor: c.surfaceSunken, borderColor: c.line },
      ]}
      icon={() => <Icon name="image" size={22} color={c.blue} />}
      onPressActionButton={pickImage}
    />
  );

  const renderMessageImage = (props: any) => {
    const uri = props?.currentMessage?.image;
    if (!uri) return null;
    return (
      <Image
        source={{ uri }}
        resizeMode="cover"
        style={{
          width: 160,
          height: 160,
          borderRadius: radius.sm,
          margin: 3,
        }}
      />
    );
  };

  const renderChatFooter = () => {
    if (!uploading) return null;
    return (
      <View style={styles.uploadingFooter}>
        <ActivityIndicator size="small" color={c.blue} />
        <DText variant="caption" color="inkMuted">
          {t("Uploading image...")}
        </DText>
      </View>
    );
  };

  const renderInputToolbar = (props: any) => (
    <InputToolbar
      {...props}
      containerStyle={{
        backgroundColor: c.surfaceRaised,
        borderTopColor: c.line,
        borderTopWidth: 1,
        paddingHorizontal: space[3],
        paddingTop: space[2],
        paddingBottom: isAndroid ? space[1] : Math.max(insets.bottom, 6),
      }}
      primaryStyle={{ alignItems: "center", minHeight: 60 }}
      renderComposer={(composerProps) => (
        <Composer
          {...composerProps}
          placeholderTextColor={c.inkMuted}
          textInputStyle={[
            type.body,
            {
              color: c.ink,
              backgroundColor: c.surfaceRaised,
              borderColor: c.line,
              borderWidth: 1,
              borderRadius: radius.pill,
              paddingHorizontal: space[4],
              paddingTop: 11,
              paddingBottom: 11,
              marginLeft: 0,
              marginTop: 0,
              marginBottom: 0,
              minHeight: 48,
            },
          ]}
          textInputProps={{
            ...composerProps.textInputProps,
            textAlignVertical: "center",
          }}
        />
      )}
      wrapperStyle={{ alignItems: "center" }}
    />
  );

  const renderBubble = (props: any) => (
    <Bubble
      {...props}
      textStyle={{
        right: [type.body, { color: c.onBlue }],
        left: [type.body, { color: c.ink }],
      }}
      wrapperStyle={{
        right: { ...styles.bubbleRight, backgroundColor: c.blue },
        left: { ...styles.bubbleLeft, backgroundColor: c.surfaceRaised },
      }}
      usernameStyle={{ color: c.inkMuted }}
    />
  );

  const scrollToBottomComponent = () => (
    <Icon name="chevron-down" size={22} color={c.blue} />
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.surface }}
      behavior={isIOS ? "padding" : undefined}
      enabled={isIOS}
      keyboardVerticalOffset={0}
    >
      <GiftedChat
        messages={messages}
        messageContainerRef={messageContainerRef}
        user={{
          _id: profile?._id ?? "",
          name: profile?.name ?? undefined,
        }}
        alwaysShowSend
        renderBubble={renderBubble}
        renderInputToolbar={renderInputToolbar}
        renderActions={supportsImageMessages ? renderActions : undefined}
        renderMessageImage={renderMessageImage}
        renderChatFooter={renderChatFooter}
        renderSend={renderSend}
        scrollToBottom
        scrollToBottomComponent={scrollToBottomComponent}
        renderAvatar={null}
        renderUsernameOnMessage
        renderTime={(props) => <ChatTime {...props} />}
        dateFormat="DD.MM.YYYY"
        dateFormatCalendar={{ sameDay: `[${t("Today")}]` }}
        inverted={true}
        isKeyboardInternallyHandled={!isIOS}
        timeTextStyle={{
          left: { color: c.inkMuted },
          right: { color: c.onBlue, opacity: 0.8 },
        }}
        placeholder={t("Chats Here")}
        keyboardShouldPersistTaps="handled"
        bottomOffset={0}
        minComposerHeight={44}
        maxComposerHeight={120}
        text={inputMessage ?? ""}
        onInputTextChanged={(m) => setInputMessage(String(m ?? ""))}
        textInputProps={{ placeholderTextColor: c.inkMuted }}
        messagesContainerStyle={{
          backgroundColor: c.surface,
          paddingBottom: space[3],
        }}
        listViewProps={{
          // @ts-expect-error valid FlatList prop missing from ListViewProps typing
          keyboardDismissMode:
            Platform.OS === "ios" ? "interactive" : "on-drag",
          maintainVisibleContentPosition: {
            minIndexForVisible: 0,
          },
          showsVerticalScrollIndicator: false,
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  actionButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    marginBottom: 2,
  },
  sendButton: {
    width: 48,
    height: 48,
    marginLeft: 10,
    marginRight: 2,
    marginBottom: 1,
  },
  uploadingFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 10,
  },
  bubbleRight: {
    padding: 5,
    marginBottom: 5,
    borderTopLeftRadius: radius.md,
    borderTopRightRadius: radius.md,
    borderBottomLeftRadius: radius.md,
    borderBottomRightRadius: 4,
  },
  bubbleLeft: {
    padding: 5,
    borderTopLeftRadius: radius.md,
    borderTopRightRadius: radius.md,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: radius.md,
  },
});
