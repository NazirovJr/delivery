import { useApptheme } from "@/lib/context/theme.context";
import { colors } from "@/lib/ui/dastras";
import { useMemo } from "react";

// Earnings palette from the Dastras tokens: blue bars, saffron highlight.
export const useEarningsTheme = () => {
  const { currentTheme } = useApptheme();

  return useMemo(() => {
    const isDark = currentTheme === "dark";
    const c = colors[isDark ? "dark" : "light"];

    return {
      accent: c.blue,
      highlight: c.saffron,
      accentSoft: c.blueSoft,
      canvas: c.surface,
      divider: c.line,
      iconSurface: c.blueSoft,
      mutedText: c.inkMuted,
      overlay: "rgba(12, 26, 79, 0.5)",
      primaryText: c.ink,
      rule: c.line,
      skeletonBase: c.surfaceSunken,
      skeletonHighlight: c.line,
      surface: c.surfaceRaised,
      surfaceEnd: c.surfaceRaised,
      surfaceRaised: c.surfaceSunken,
    };
  }, [currentTheme]);
};
