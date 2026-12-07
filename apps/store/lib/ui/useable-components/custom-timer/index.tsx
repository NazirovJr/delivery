import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

// Hooks
import { useDastras } from "@/lib/ui/dastras";

interface TimerProps {
  duration: number; // Duration in seconds
}

const CountdownTimer: React.FC<TimerProps> = ({ duration }) => {
  // Hooks
  const { c } = useDastras();
  const normalizedDuration = Math.max(0, Math.floor(duration));

  // States
  const [timeLeft, setTimeLeft] = useState(normalizedDuration);

  // UseEffects
  useEffect(() => {
    setTimeLeft(normalizedDuration);
  }, [normalizedDuration]);

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Convert seconds to HH:MM:SS format
  const formatTime = (time: number) => {
    const hours = Math.floor(time / 3600);
    const minutes = Math.floor((time % 3600) / 60);
    const seconds = Math.floor(time % 60);

    return {
      hours: String(hours).padStart(2, "0"),
      minutes: String(minutes).padStart(2, "0"),
      seconds: String(seconds).padStart(2, "0"),
    };
  };

  const { hours, minutes, seconds } = formatTime(timeLeft);
  const isOverdue = hours === "00" && minutes === "00" && seconds === "00";

  return (
    <View style={styles.container}>
      <View style={styles.timerRow}>
        <View style={styles.box}>
          <Text
            style={[
              styles.timerText,
              { color: isOverdue ? c.danger : c.ink },
            ]}
          >
            {hours}
          </Text>
        </View>
        <Text style={[styles.colon, { color: c.inkMuted }]}>
          :
        </Text>
        <View style={styles.box}>
          <Text
            style={[
              styles.timerText,
              { color: isOverdue ? c.danger : c.ink },
            ]}
          >
            {minutes}
          </Text>
        </View>
        <Text style={[styles.colon, { color: c.inkMuted }]}>
          :
        </Text>
        <View style={styles.box}>
          <Text
            style={[
              styles.timerText,
              { color: isOverdue ? c.danger : c.ink },
            ]}
          >
            {seconds}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
  },
  timerRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  box: {
    width: 32,
    height: 36,
    backgroundColor: "transparent",
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
  },
  timerText: {
    fontSize: 22,
    fontVariant: ["tabular-nums"],
    fontFamily: "Onest-Bold",
  },
  colon: {
    fontFamily: "Onest-Bold",
    marginHorizontal: 2,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: 200,
    marginTop: 5,
  },
  label: {
    fontSize: 14,
    fontWeight: "bold",
    textAlign: "center",
    color: "black",
  },
});

export default CountdownTimer;
