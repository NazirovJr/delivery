import { useApolloClient, type DocumentNode } from "@apollo/client";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { logger } from "@dastras/core";
import { Button, DText } from "@/lib/ui/dastras";

const LOAD_TIMEOUT = 10_000;

// The customer's recording "how to find my house".
export function VoiceNoteButton({ url, refetch }: { url: string; refetch: DocumentNode }) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const player = useAudioPlayer(null);
  const { playing, isLoaded, didJustFinish } = useAudioPlayerStatus(player);
  const [asked, setAsked] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (didJustFinish) setAsked(false);
  }, [didJustFinish]);

  // The link lives for an hour: when nothing loads, fetch the order again for a new one
  useEffect(() => {
    if (!asked || isLoaded) return;
    const timer = setTimeout(() => {
      setAsked(false);
      setFailed(true);
      client.refetchQueries({ include: [refetch] }).catch((error) => logger.warn("Voice note refetch failed", error));
    }, LOAD_TIMEOUT);
    return () => clearTimeout(timer);
  }, [asked, isLoaded, client, refetch]);

  const toggle = async () => {
    if (asked || playing) {
      player.pause();
      setAsked(false);
      return;
    }
    setFailed(false);
    try {
      await setAudioModeAsync({ playsInSilentMode: true });
      player.replace({ uri: url });
      player.play();
      setAsked(true);
    } catch (error) {
      logger.error("Voice note playback failed", error);
      setFailed(true);
    }
  };

  return (
    <View className="gap-1 py-1">
      <Button
        variant="quiet"
        label={asked || playing ? t("Stop") : t("Listen how to find the house")}
        loading={asked && !isLoaded}
        onPress={toggle}
      />
      {failed && (
        <DText variant="caption" color="danger">
          {t("Could not play the recording. Tap again.")}
        </DText>
      )}
    </View>
  );
}
