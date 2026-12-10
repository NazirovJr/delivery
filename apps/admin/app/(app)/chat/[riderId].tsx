/* eslint-disable @typescript-eslint/no-explicit-any */
import { ChatTime } from "@dastras/core";
import { useMutation, useQuery, useSubscription } from "@apollo/client";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, KeyboardAvoidingView, Platform, StyleSheet } from "react-native";
import { Bubble, Composer, GiftedChat, IMessage, InputToolbar } from "react-native-gifted-chat";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  OFFICE_CHAT,
  OFFICE_MARK_CHAT_READ,
  OFFICE_RIDER,
  OFFICE_SEND_MESSAGE,
  SUBSCRIPTION_OFFICE_CHAT,
} from "@/lib/apollo/documents";
import { Message } from "@/lib/hooks/useOffice";
import { Screen } from "@/lib/ui/common";
import { AppBar, Icon, IconButton, radius, space, type, useDastras } from "@/lib/ui/dastras";
import { callNumber } from "@/lib/utils/call-number";
import { ratingLabel } from "@/lib/utils/office-ratings";
import { withCapability } from "@/lib/ui/RequireCapability";

const OFFICE = "office";

function ChatScreen() {
  const { riderId } = useLocalSearchParams<{ riderId: string }>();
  const { t } = useTranslation();
  const { c } = useDastras();
  const insets = useSafeAreaInsets();
  const isIOS = Platform.OS === "ios";
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");

  const rider = useQuery(OFFICE_RIDER, { variables: { id: riderId } }).data?.officeRider;
  const chat = useQuery(OFFICE_CHAT, { variables: { riderId }, fetchPolicy: "network-only" });

  // Merge by id, newest first (the order GiftedChat wants).
  const merge = useCallback((incoming: Message[]) => {
    setMessages((prev) => {
      const byId = new Map(prev.map((m) => [m._id, m]));
      incoming.forEach((m) => byId.set(m._id, m));
      return [...byId.values()].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    });
  }, []);

  useEffect(() => {
    if (chat.data?.officeChat) merge(chat.data.officeChat);
  }, [chat.data, merge]);

  useSubscription(SUBSCRIPTION_OFFICE_CHAT, {
    variables: { riderId },
    onData: ({ data }) => {
      const m = data.data?.subscriptionOfficeChat;
      if (m) merge([m]);
    },
  });

  const [markRead] = useMutation(OFFICE_MARK_CHAT_READ, { variables: { riderId }, refetchQueries: ["OfficeRiders"] });
  const unreadFromRider = messages.filter((m) => !m.fromOffice && !m.isRead).length;
  useEffect(() => {
    if (!unreadFromRider) return;
    markRead().then(() => setMessages((prev) => prev.map((m) => (m.fromOffice ? m : { ...m, isRead: true })))).catch(() => {});
  }, [unreadFromRider, markRead]);

  const [send, sending] = useMutation(OFFICE_SEND_MESSAGE, {
    onCompleted: (d) => merge([d.officeSendMessage]),
    onError: () => Alert.alert(t("common.error")),
  });
  const onSend = () => {
    const text = input.trim();
    if (!text || sending.loading) return;
    setInput("");
    void send({ variables: { riderId, message: text } });
  };

  const name = rider?.name ?? t("chats.courier");
  const giftedMessages = useMemo<IMessage[]>(
    () =>
      messages.map((m) => ({
        _id: m._id,
        text: m.message,
        createdAt: new Date(m.createdAt),
        user: m.fromOffice ? { _id: OFFICE, name: m.senderName ?? t("chats.office") } : { _id: String(riderId), name },
      })),
    [messages, riderId, name, t],
  );

  const renderInputToolbar = (props: any) => (
    <InputToolbar
      {...props}
      containerStyle={{
        backgroundColor: c.surfaceRaised,
        borderTopColor: c.line,
        borderTopWidth: 1,
        paddingHorizontal: space[3],
        paddingTop: space[2],
        paddingBottom: isIOS ? Math.max(insets.bottom, 6) : space[1],
      }}
      primaryStyle={{ alignItems: "center", minHeight: 60 }}
      renderComposer={(p: any) => (
        <Composer
          {...p}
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
          textInputProps={{ ...p.textInputProps, textAlignVertical: "center" }}
        />
      )}
      wrapperStyle={{ alignItems: "center" }}
    />
  );

  const renderBubble = (props: any) => (
    <Bubble
      {...props}
      textStyle={{ right: [type.body, { color: c.onBlue }], left: [type.body, { color: c.ink }] }}
      wrapperStyle={{
        right: { ...styles.bubbleRight, backgroundColor: c.blue },
        left: { ...styles.bubbleLeft, backgroundColor: c.surfaceRaised },
      }}
      usernameStyle={{ color: c.inkMuted }}
    />
  );

  return (
    <Screen>
      <AppBar
        title={name}
        subtitle={rider ? [ratingLabel(rider.rating), t("riders.load", { n: rider.activeOrders })].filter(Boolean).join(" · ") : undefined}
        onBack={() => router.back()}
        backLabel={t("common.back")}
        actions={<IconButton icon="phone" label={t("common.call")} variant="blue" onPress={() => callNumber(rider?.phone)} />}
        style={{ paddingHorizontal: space[4] }}
      />
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.surface }} behavior={isIOS ? "padding" : undefined} enabled={isIOS}>
        <GiftedChat
          messages={giftedMessages}
          user={{ _id: OFFICE }}
          text={input}
          onInputTextChanged={(m) => setInput(String(m ?? ""))}
          alwaysShowSend
          renderBubble={renderBubble}
          renderInputToolbar={renderInputToolbar}
          renderSend={() => <IconButton icon="chat" label={t("chats.send")} variant="blue" style={styles.send} onPress={onSend} />}
          scrollToBottomComponent={() => <Icon name="chevron-down" size={22} color={c.blue} />}
          renderAvatar={null}
          renderUsernameOnMessage
          renderTime={(props) => <ChatTime {...props} />}
          dateFormat="DD.MM.YYYY"
          dateFormatCalendar={{ sameDay: `[${t("common.today")}]` }}
          inverted
          isKeyboardInternallyHandled={!isIOS}
          timeTextStyle={{ left: { color: c.inkMuted }, right: { color: c.onBlue, opacity: 0.8 } }}
          placeholder={t("chats.placeholder")}
          keyboardShouldPersistTaps="handled"
          bottomOffset={0}
          minComposerHeight={44}
          maxComposerHeight={120}
          messagesContainerStyle={{ backgroundColor: c.surface, paddingBottom: space[3] }}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  send: { width: 48, height: 48, marginLeft: 10, marginRight: 2, marginBottom: 1 },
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

export default withCapability("couriers", ChatScreen);
