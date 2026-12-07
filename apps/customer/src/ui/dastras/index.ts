// Dastras UI kit. Canonical copy lives in design/kit; apps get it via `node design/sync.mjs`.
export * from "./tokens";
export * from "./theme";
export * from "./Icon";
export * from "./Atlas";
export * from "./controls";
export * from "./cards";

// Pass to expo-font (useFonts / Font.loadAsync) before the first render.
export const dastrasFonts = {
  "Onest-Regular": require("./fonts/Onest-Regular.ttf"),
  "Onest-Medium": require("./fonts/Onest-Medium.ttf"),
  "Onest-SemiBold": require("./fonts/Onest-SemiBold.ttf"),
  "Onest-Bold": require("./fonts/Onest-Bold.ttf"),
  "Exo2-BlackItalic": require("./fonts/Exo2-BlackItalic.ttf"),
};
