import { UPDATE_WORK_SCHEDULE } from "@/lib/apollo/mutations/rider.mutation";
import { useUserContext } from "@/lib/context/global/user.context";
import { FlashMessageComponent } from "@/lib/ui/useable-components";
import SpinnerComponent from "@/lib/ui/useable-components/spinner";

import { TimeSlot, WorkSchedule } from "@/lib/utils/interfaces";
import { ApolloError, useMutation } from "@apollo/client";

import { Button, Card, DText, IconButton, Press, radius, space, useDastras } from "@/lib/ui/dastras";
import CustomSwitch from "@/lib/ui/useable-components/switch-button";
import { useFieldBox } from "@/lib/ui/screen-components/profile/forms/form-field";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Animated,
  FlatList,
  ScrollView,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { logger } from "@dastras/core";

const daysOfWeek = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

// Generate 24-hour time slots (every 15 minutes)
const generateTimeSlots = () => {
  const times = [];
  for (let h = 0; h < 24; h++) {
    for (let m = 0; m < 60; m += 15) {
      const formattedTime = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      times.push(formattedTime);
    }
  }
  return times;
};
const timeOptions = generateTimeSlots();

export default function ScheduleScreen() {
  // Hooks
  const { c, shadow } = useDastras();
  const box = useFieldBox();
  const { t } = useTranslation();
  // States
  const [schedule, setSchedule] = useState<WorkSchedule[]>();
  const [dropdown, setDropdown] = useState<{
    dayIndex: number;
    slotIndex: number;
    type: "start" | "end";
  } | null>(null);
  const [timeZone, setTimeZone] = useState("");

  // Animation refs
  const fadeAnim = useRef(new Animated.Value(0)).current; // Opacity
  const translateYAnim = useRef(new Animated.Value(20)).current; // Slide up
  const parallaxAnim = useRef(new Animated.Value(0)).current; // Parallax effect

  // Context
  const { dataProfile, refetchProfile, loadingProfile } = useUserContext();

  // API Hook
  const [updateSchedule, { loading: isUpatingSchedule }] =
    useMutation(UPDATE_WORK_SCHEDULE);

  // Handler
  const onHandlerSubmit = async () => {
    try {
      const overlapping_day = hasOverlappingSlots(schedule ?? []);

      if (overlapping_day) {
        FlashMessageComponent({
          message: `${t(overlapping_day)} ${t("has overlapping slots")}`,
        });
        return;
      }

      // eslint-disable-next-line unused-imports/no-unused-vars
      const cleaned_work_schedule = schedule?.map(({ __typename, ...day }) => ({
        ...day,
        slots: day.slots.map((slot) => {
          // eslint-disable-next-line unused-imports/no-unused-vars, @typescript-eslint/no-unused-vars
          const { __typename: slot_timename, ...cleanSlot } = slot;
          return cleanSlot;
        }),
      }));

      await updateSchedule({
        variables: {
          riderId: dataProfile?._id,
          workSchedule: cleaned_work_schedule,
          timeZone,
        },
        onCompleted: async () => {
          await refetchProfile();

          FlashMessageComponent({
            message: t("Work Schedule has been updated successfully"),
          });
        },
        onError: (error) => {
          FlashMessageComponent({
            message:
              error.graphQLErrors[0]?.message ?? t("Something went wrong"),
          });
        },
      });
      // eslint-disable-next-line unused-imports/no-unused-vars
    } catch (err) {
      const error = err as ApolloError;
      // FlashMessageComponent({
      //   message: error?.message || t("Something went wrong"),
      // });
      logger.error("error work0schedule", error);
    }
  };

  // Handlers
  const toggleDay = (index: number) => {
    const updatedSchedule = [...(schedule ?? [])];
    updatedSchedule[index].enabled = !updatedSchedule[index].enabled;
    setSchedule(updatedSchedule);
  };

  const hasOverlappingSlots = (schedule: WorkSchedule[]): string => {
    // Helper function to convert time string (HH:mm) to minutes
    const timeToMinutes = (time: string) => {
      const [hours, minutes] = time.split(":").map(Number);
      return hours * 60 + minutes;
    };

    for (const daySchedule of schedule) {
      if (!daySchedule.enabled) continue; // Skip disabled days

      const slots = daySchedule.slots;

      // Sort slots by start time to ensure proper order
      const sortedSlots = [...slots].sort(
        (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime)
      );

      for (let i = 0; i < sortedSlots.length - 1; i++) {
        const currentEnd = timeToMinutes(sortedSlots[i].endTime);
        const nextStart = timeToMinutes(sortedSlots[i + 1].startTime);

        // If the next slot starts before the current one ends, there's an overlap
        if (nextStart < currentEnd) {
          return daySchedule.day;
        }
      }
    }

    return "";
  };

  const updateTime = (
    dayIndex: number,
    slotIndex: number,
    type: "startTime" | "endTime",
    value: string
  ) => {
    const updatedSchedule = JSON.parse(JSON.stringify(schedule));

    // Get the current slot
    const slot = updatedSchedule[dayIndex].slots[slotIndex];

    // Helper function to convert time string (HH:mm) to minutes
    const timeToMinutes = (time: string) => {
      const [hours, minutes] = time.split(":").map(Number);
      return hours * 60 + minutes;
    };

    const newTime = timeToMinutes(value);

    if (type === "startTime") {
      // Ensure new startTime is before endTime
      if (slot.endTime && newTime >= timeToMinutes(slot.endTime)) {
        FlashMessageComponent({
          message: t("Start time must be earlier than end time"),
        });
        return;
      }
    } else if (type === "endTime") {
      // Ensure new endTime is after startTime
      if (slot.startTime && newTime <= timeToMinutes(slot.startTime)) {
        FlashMessageComponent({
          message: t("End time must be greater than start time"),
        });
        return;
      }
    }

    // Check for overlaps with other slots in the same day
    const isOverlapping = updatedSchedule[dayIndex].slots.some(
      (otherSlot: TimeSlot, idx: number) => {
        if (idx === slotIndex) return false; // Skip checking the current slot

        const otherStart = timeToMinutes(otherSlot.startTime);
        const otherEnd = timeToMinutes(otherSlot.endTime);

        if (type === "startTime") {
          return newTime < otherEnd && newTime >= otherStart;
        } else {
          return newTime > otherStart && newTime <= otherEnd;
        }
      }
    );

    if (isOverlapping) {
      FlashMessageComponent({
        message: t("Time slot overlaps with another existing slot"),
      });
      return;
    }

    // Update the slot value
    updatedSchedule[dayIndex].slots[slotIndex][type] = value;
    setSchedule(updatedSchedule);
    closeDropdown(); // Close dropdown after selection
  };

  const addSlot = (dayIndex: number) => {
    const updatedSchedule = schedule ? [...schedule] : [];
    updatedSchedule[dayIndex].slots.push({
      startTime: "09:00",
      endTime: "23:45",
      __typename: "TimeSlot",
    });
    setSchedule(updatedSchedule);
  };

  const removeSlot = (dayIndex: number, slotIndex: number) => {
    const updatedSchedule = schedule ? [...schedule] : [];
    updatedSchedule[dayIndex].slots.splice(slotIndex, 1);
    setSchedule(updatedSchedule);
  };

  const closeDropdown = () => {
    if (dropdown) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(translateYAnim, {
          toValue: 20,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setDropdown(null); // Hide dropdown after animation
      });
    }
  };

  // Handle dropdown animations
  useEffect(() => {
    if (dropdown) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(translateYAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [dropdown]);

  useEffect(() => {
    if (!dataProfile) return;

    setSchedule(
      (dataProfile?.workSchedule?.length ?? 0) > 0
        ? JSON.parse(JSON.stringify(dataProfile?.workSchedule))
        : daysOfWeek.map((day) => ({
            day,
            enabled: false,
            slots: [{ startTime: "09:00", endTime: "17:00" }],
          }))
    );

    // Auto-detect user's time zone on first render
    const detectedTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    setTimeZone(detectedTimeZone);
  }, [dataProfile]);

  return (
    <View className="flex-1 items-center" style={{ backgroundColor: c.surface }}>
      <View className="h-[80%] w-full" style={{ padding: space[3] }}>
        {loadingProfile ? (
          <SpinnerComponent />
        ) : (
          <FlatList
            data={schedule}
            keyExtractor={(item) => item.day}
            showsVerticalScrollIndicator={false}
            renderItem={({ item, index }) => {
              return (
                <Card style={{ marginBottom: space[3] }}>
                  <View className="flex-row justify-between items-center">
                    <DText variant="bodyStrong">{t(item.day)}</DText>
                    <CustomSwitch
                      value={item.enabled}
                      onToggle={() => toggleDay(index)}
                    />
                  </View>

                  {item.enabled && (
                    <View style={{ marginTop: space[2] }}>
                      {item.slots.map((slot, slotIndex) => {
                        const isTapped = (type: "start" | "end") =>
                          dropdown?.dayIndex === index &&
                          dropdown?.slotIndex === slotIndex &&
                          dropdown?.type === type;

                        return (
                          <View
                            key={slotIndex}
                            className="flex-row items-center justify-between"
                            style={{ marginTop: space[2], gap: space[2] }}
                          >
                            {(["start", "end"] as const).map((type, i) => (
                              <View
                                key={type}
                                className="flex-1 flex-row items-center"
                                style={{ gap: space[2] }}
                              >
                                <Press
                                  accessibilityRole="button"
                                  onPress={() =>
                                    setDropdown({ dayIndex: index, slotIndex, type })
                                  }
                                  style={[
                                    box,
                                    {
                                      flex: 1,
                                      borderColor: isTapped(type) ? c.blue : c.line,
                                    },
                                  ]}
                                >
                                  <DText align="center">
                                    {type === "start" ? slot.startTime : slot.endTime}
                                  </DText>
                                </Press>
                                {i === 0 && <DText color="inkMuted">-</DText>}
                              </View>
                            ))}

                            {item.slots.length > 1 && slotIndex !== 0 && (
                              <IconButton
                                icon="close"
                                label={t("Remove slot")}
                                onPress={() => removeSlot(index, slotIndex)}
                              />
                            )}

                            {slotIndex === 0 && (
                              <IconButton
                                icon="plus"
                                label={t("Add")}
                                variant="saffron"
                                onPress={() => addSlot(index)}
                              />
                            )}
                          </View>
                        );
                      })}
                    </View>
                  )}
                </Card>
              );
            }}
          />
        )}
      </View>

      {!loadingProfile && (
        <View className="w-full px-4 pb-6">
          <Button
            label={t("Update Schedule")}
            variant="primary"
            size="lg"
            block
            loading={isUpatingSchedule}
            onPress={onHandlerSubmit}
          />
        </View>
      )}

      {dropdown && (
        <>
          <TouchableWithoutFeedback onPress={closeDropdown}>
            <View
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: "transparent",
              }}
            />
          </TouchableWithoutFeedback>

          <Animated.View
            className="mb-[6rem]"
            style={[
              {
                position: "absolute",
                bottom: -80,
                left: 5,
                right: 5,
                backgroundColor: c.surfaceRaised,
                borderRadius: radius.md,
                padding: space[3],
                opacity: fadeAnim,
                transform: [
                  { translateY: translateYAnim },
                  {
                    translateY: parallaxAnim.interpolate({
                      inputRange: [0, 300],
                      outputRange: [0, -30],
                      extrapolate: "clamp",
                    }),
                  },
                ],
              },
              shadow.float,
            ]}
          >
            <DText variant="h3" style={{ marginBottom: space[2] }}>
              {t("Select Time Slot")}
            </DText>

            <ScrollView
              style={{ maxHeight: 300 }}
              onScroll={Animated.event(
                [{ nativeEvent: { contentOffset: { y: parallaxAnim } } }],
                { useNativeDriver: false }
              )}
              scrollEventThrottle={16}
            >
              {timeOptions.map((time) => (
                <Press
                  key={time}
                  accessibilityRole="button"
                  onPress={() =>
                    updateTime(
                      dropdown.dayIndex,
                      dropdown.slotIndex,
                      dropdown.type === "start" ? "startTime" : "endTime",
                      time
                    )
                  }
                  pressedStyle={{ opacity: 0.6 }}
                  style={{
                    padding: space[2],
                    borderBottomWidth: 1,
                    borderBottomColor: c.line,
                  }}
                >
                  <DText align="center">{time}</DText>
                </Press>
              ))}
            </ScrollView>
          </Animated.View>
        </>
      )}
    </View>
  );
}
