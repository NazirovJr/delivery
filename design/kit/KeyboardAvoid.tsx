import React, { useEffect, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Platform } from "react-native";

/**
 * KeyboardAvoidingView that lets go of the space when the keyboard closes. On Android with
 * edge-to-edge the plain one keeps a gap of the system bars' height under the pinned button.
 */
export function KeyboardAvoid(props: React.ComponentProps<typeof KeyboardAvoidingView>) {
  const [open, setOpen] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const subscriptions = [
      Keyboard.addListener("keyboardDidShow", () => setOpen(true)),
      Keyboard.addListener("keyboardDidHide", () => setOpen(false)),
    ];
    return () => subscriptions.forEach((s) => s.remove());
  }, []);
  return <KeyboardAvoidingView {...props} enabled={Platform.OS === "ios" || open} />;
}
