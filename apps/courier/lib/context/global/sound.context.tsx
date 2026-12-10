/* eslint-disable @typescript-eslint/no-require-imports */
import { useCallback, useEffect, useRef } from "react";
import { useAudioPlayer, AudioSource } from "expo-audio";
// Interface
// Context/Hooks
import { useUserContext } from "./user.context";
import { IOrder } from "@/lib/utils/interfaces/order.interface";
import { logger } from "@dastras/core";

// Beeps while there is a new order this rider can take. Renders nothing.
export const NewOrderBeep = () => {
  const isPlayingRef = useRef(false);
  const isMountedRef = useRef(true);

  // Context/Hooks
  const { assignedOrders } = useUserContext();

  // Create audio player
  const player = useAudioPlayer(require("@/lib/assets/sound/beep3.mp3") as AudioSource);

  // Handlers
  const playSound = useCallback(() => {
    if (!isMountedRef.current || isPlayingRef.current) return;

    try {
      player.loop = true;
      player.play();
      isPlayingRef.current = true;
    } catch (err) {
      isPlayingRef.current = false;
      logger.error("Error playing sound:", err);
    }
  }, [player]);

  const stopSound = useCallback(() => {
    if (!isMountedRef.current || !isPlayingRef.current) return;

    isPlayingRef.current = false;
    try {
      player.pause();
    } catch (err) {
      if (!String(err).includes("already released")) {
        logger.error("Error stopping sound:", err);
      }
    }
  }, [player]);

  // Audio player event listeners
  useEffect(() => {
    // Sound is non-critical: a released or unavailable player (no audio device) must not throw here.
    let playingSubscription: { remove: () => void } | undefined;
    try {
      playingSubscription = player.addListener('playbackStatusUpdate', (status) => {
        isPlayingRef.current = status.playing;
      });
    } catch (err) {
      logger.error("Error subscribing to the sound player:", err);
    }

    return () => {
      try {
        playingSubscription?.remove();
      } catch {
        // the player may already be released
      }
    };
  }, [player]);

  // Use Effect
  useEffect(() => {
    if (assignedOrders) {
      // Only beep for orders that are actually available for THIS rider to
      // grab (accepted by the restaurant, unassigned, not yet picked up) —
      // matching the "New Orders" tab filter (new-orders.tsx). Without the
      // `!o.rider` check, any order already assigned to a rider (this one or
      // another) and simply not yet picked up kept the beep looping even
      // though there was nothing left to accept.
      const new_order = assignedOrders?.find(
        (o: IOrder) =>
          o.orderStatus === "ACCEPTED" && !o?.rider && !o?.isPickedUp,
      );

      const shouldPlaySound = !!new_order;

      if (shouldPlaySound) {
        playSound();
      } else {
        stopSound();
      }
    } else {
      stopSound();
    }
  }, [assignedOrders, playSound, stopSound]);

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      isPlayingRef.current = false;
      try {
        player.pause();
      } catch {
        // expo-audio may release its shared object before React cleanup runs.
      }
    };
  }, [player]);

  return null;
};
