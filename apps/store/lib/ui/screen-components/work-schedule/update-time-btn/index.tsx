// Hooks
import { DText, useDastras } from "@/lib/ui/dastras";

// Core
import { TouchableOpacity } from "react-native";

function UpdateTimeBtn({
  updateTime,
  dropdown,
  time,
}: {
  updateTime: (
    dayIndex: number,
    slotIndex: number,
    type: "startTime" | "endTime",
    value: string,
  ) => void;
  dropdown: {
    dayIndex: number;
    slotIndex: number;
    type: "start" | "end";
  };
  time: string;
}) {
  // Hooks
  const { c } = useDastras();
  return (
    <TouchableOpacity
      key={time}
      onPress={() =>
        updateTime(
          dropdown.dayIndex,
          dropdown.slotIndex,
          dropdown.type === "start" ? "startTime" : "endTime",
          time,
        )
      }
      style={{ minHeight: 44, justifyContent: "center", borderBottomWidth: 1, borderColor: c.line }}
    >
      <DText variant="bodyLg" align="center">
        {time}
      </DText>
    </TouchableOpacity>
  );
}

export default UpdateTimeBtn;
