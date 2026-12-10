import { Component, ReactNode } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import { logger } from "@dastras/core";

import { Button, DText } from "@/lib/ui/dastras";

interface Props {
  // Rendered after a crash. `null` hides a non-critical widget; `undefined` shows the retry screen.
  fallback?: ReactNode;
  scope: string;
  children: ReactNode;
}

function RetryScreen({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 }}>
      <DText variant="body" style={{ textAlign: "center" }}>
        {t("Something went wrong")}
      </DText>
      <Button label={t("Try again")} variant="primary" onPress={onRetry} />
    </View>
  );
}

// Without a boundary a render or effect error unmounts the whole tree and leaves a blank screen.
export default class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    logger.error(`UI crashed in ${this.props.scope}`, error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    return <RetryScreen onRetry={() => this.setState({ failed: false })} />;
  }
}
