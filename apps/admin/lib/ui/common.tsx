import { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, TextInputProps, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, DText, radius, Spinner, space, type, useDastras } from "@/lib/ui/dastras";

// Page frame: surface background, status-bar inset on top.
export function Screen({ children }: { children: ReactNode }) {
  const { c } = useDastras();
  const insets = useSafeAreaInsets();
  return <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>{children}</View>;
}

// Shown while live order updates are down: the lists on screen may be stale.
export function LiveOffNotice({ label }: { label: string }) {
  return (
    <View style={{ paddingHorizontal: space[4], paddingBottom: space[2] }}>
      <DText variant="caption" color="danger">{label}</DText>
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return (
    <View style={styles.center}>
      <DText color="inkMuted" align="center">{text}</DText>
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <Spinner />
    </View>
  );
}

export function ErrorState({ onRetry, label, retry }: { onRetry: () => void; label: string; retry: string }) {
  return (
    <View style={styles.center}>
      <DText color="inkMuted" align="center" style={{ marginBottom: space[4] }}>{label}</DText>
      <Button label={retry} variant="quiet" onPress={onRetry} />
    </View>
  );
}

export function TextField({ style, ...rest }: TextInputProps) {
  const { c } = useDastras();
  return (
    <TextInput
      placeholderTextColor={c.inkMuted}
      {...rest}
      style={[
        type.body,
        styles.input,
        { color: c.ink, backgroundColor: c.surfaceRaised, borderColor: c.line },
        style,
      ]}
    />
  );
}

// Bottom sheet over a dimmed screen. Keyboard-aware so a reason field stays visible.
export function Sheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const { c } = useDastras();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Pressable style={styles.scrim} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: Math.max(insets.bottom, space[4]) }]}>
          <DText variant="h2" style={{ marginBottom: space[3] }}>{title}</DText>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: space[6] },
  input: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: space[4], minHeight: 48 },
  scrim: { flex: 1, backgroundColor: "rgba(6,9,20,0.5)" },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: space[4],
    maxHeight: "85%",
  },
});
