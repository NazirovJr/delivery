// Dastras UI kit (@dastras/kit): apps depend on it as a local package. Edit tokens.json, then run node design/gen-tokens.mjs for tokens.ts.
export * from "./tokens";
export * from "./format";
export * from "./theme";
export * from "./Icon";
export * from "./Atlas";
export * from "./controls";
export * from "./cards";
export * from "./BottomSheetModal";
export * from "./KeyboardAvoid";
export * from "./StartScreen";

// Pass to expo-font (useFonts / Font.loadAsync) before the first render.
export const dastrasFonts = {
  "Onest-Regular": require("./fonts/Onest-Regular.ttf"),
  "Onest-Medium": require("./fonts/Onest-Medium.ttf"),
  "Onest-SemiBold": require("./fonts/Onest-SemiBold.ttf"),
  "Onest-Bold": require("./fonts/Onest-Bold.ttf"),
  "Exo2-BlackItalic": require("./fonts/Exo2-BlackItalic.ttf"),
};
