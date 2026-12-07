// Core
import { Pressable, View } from "react-native";

// Hooks
import { Card, DText, IconButton, useDastras } from "@/lib/ui/dastras";
import CustomSwitch from "@/lib/ui/useable-components/switch-button";
import { WorkSchedule } from "@/lib/utils/interfaces";
import { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";

export default function WorkScheduleStack({
  item,
  index,
  toggleDay,
  removeSlot,
  addSlot,
  dropdown,
  setDropdown,
  isTogglingDay
}: {
  item: WorkSchedule;
  index: number;
  toggleDay: (index: number) => void;
  removeSlot: (index: number, slotIndex: number) => void;
  addSlot: (index: number) => void;
  dropdown: {
    dayIndex: number;
    slotIndex: number;
    type: "start" | "end";
  } | null;
  setDropdown: Dispatch<
    SetStateAction<{
      dayIndex: number;
      slotIndex: number;
      type: "start" | "end";
    } | null>
  >;
  isTogglingDay: number;
}) {
  const { c } = useDastras();
  const { t } = useTranslation();
  const slotStyle = (tapped: boolean) => ({
    flex: 1,
    minHeight: 44,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    borderRadius: 12,
    borderWidth: tapped ? 2 : 1,
    borderColor: tapped ? c.blue : c.line,
    backgroundColor: c.surfaceRaised,
  });
  const isOn = item.times.some((t) => !!t);
  return (
    <Card onPress={() => setDropdown(null)} style={{ marginVertical: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <DText variant="h3">{t(item.day)}</DText>
        <CustomSwitch
          value={isOn}
          onToggle={() => toggleDay(index)}
          isDisabled={isTogglingDay !== index && isTogglingDay !== -1}
        />
      </View>

      {isOn && (
        <View style={{ marginTop: 8 }}>
          {item.times.map((slot, slotIndex) => {
            const isStartTapped =
              dropdown?.dayIndex === index &&
              dropdown?.slotIndex === slotIndex &&
              dropdown?.type === "start";
            const isEndTapped =
              dropdown?.dayIndex === index &&
              dropdown?.slotIndex === slotIndex &&
              dropdown?.type === "end";

            return (
              <View
                key={slotIndex}
                style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 }}
              >
                <Pressable
                  accessibilityRole="button"
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  onPress={() => setDropdown({ dayIndex: index, slotIndex, type: "start" })}
                  style={slotStyle(isStartTapped)}
                >
                  <DText variant="bodyStrong">{slot.startTime.join(":")}</DText>
                </Pressable>

                <DText color="inkMuted">–</DText>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setDropdown({ dayIndex: index, slotIndex, type: "end" })}
                  style={slotStyle(isEndTapped)}
                >
                  <DText variant="bodyStrong">{slot.endTime.join(":")}</DText>
                </Pressable>

                {item.times.length > 1 && slotIndex !== 0 && (
                  <IconButton icon="minus" label={t("Remove")} variant="ghost" onPress={() => removeSlot(index, slotIndex)} />
                )}
                {slotIndex === 0 && (
                  <IconButton icon="plus" label={t("Add")} variant="blue" onPress={() => addSlot(index)} />
                )}
              </View>
            );
          })}
        </View>
      )}
    </Card>
  );
}
