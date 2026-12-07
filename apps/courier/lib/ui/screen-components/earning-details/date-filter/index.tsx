// Utils
import {
  Button,
  Card,
  DText,
  Icon,
  Press,
  radius,
  space,
  useDastras,
} from "@/lib/ui/dastras";

// Interfaces
import {
  IEarningDetailsMainProps,
  IEarningsDateFilterProps,
} from "@/lib/utils/interfaces/rider-earnings.interface";

import { useTranslation } from "react-i18next";

// Core
import { View } from "react-native";

// React Native Calendars
import { Calendar, DateData } from "react-native-calendars";
import { MarkedDates } from "react-native-calendars/src/types";

export default function EarningDetailsDateFilter({
  dateFilter,
  setDateFilter,
  handleFilterSubmit,
  isFiltering,
  isDateFilterVisible,
  setIsDateFilterVisible,
  refetchDeafult,
}: IEarningDetailsMainProps & IEarningsDateFilterProps) {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();

  // Handlers
  const handleDayPress = (day: DateData) => {
    const { dateString } = day;

    // If the user clicks on the already selected start date, reset selection
    if (dateFilter.startDate === dateString && !dateFilter.endDate) {
      setDateFilter({ startDate: "", endDate: "" });
      return;
    }

    // If no startDate or both startDate and endDate exist, reset the selection
    if (!dateFilter.startDate || (dateFilter.startDate && dateFilter.endDate)) {
      setDateFilter({ startDate: dateString, endDate: "" });
    } else {
      // If startDate exists but no endDate, set endDate only if it's after startDate
      if (new Date(dateString) >= new Date(dateFilter.startDate)) {
        setDateFilter((prev) => ({ ...prev, endDate: dateString }));
      } else {
        // Swap if the user selects an earlier date for the endDate
        setDateFilter({ startDate: dateString, endDate: "" });
      }
    }
  };

  // Generate the marked dates
  const getMarkedDates = () => {
    const markedDates: MarkedDates = {};

    if (dateFilter.startDate) {
      markedDates[dateFilter.startDate] = {
        startingDay: true,
        marked: true,
        color: c.saffron,
        textColor: c.onSaffron,
      };
    }

    if (dateFilter.endDate) {
      markedDates[dateFilter.endDate] = {
        endingDay: true,
        marked: true,
        color: c.saffron,
        textColor: c.onSaffron,
      };

      // Mark the dates in between
      const currentDate = new Date(dateFilter.startDate!);
      const endDate = new Date(dateFilter.endDate);

      while (currentDate < endDate) {
        currentDate.setDate(currentDate.getDate() + 1);
        const dateString = currentDate.toISOString().split("T")[0];
        if (dateString !== dateFilter.endDate) {
          markedDates[dateString] = {
            color: c.saffronSoft,
            textColor: c.ink,
          };
        }
      }
    }

    return markedDates;
  };

  const datesBeGetter = getMarkedDates();
  const hasFilter = !!(dateFilter.startDate || dateFilter.endDate);
  return (
    <View style={{ paddingHorizontal: space[4], paddingVertical: space[3] }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Press
          onPress={() => setIsDateFilterVisible((prev) => !prev)}
          accessibilityRole="button"
          accessibilityState={{ expanded: isDateFilterVisible }}
          pressedStyle={{ opacity: 0.7 }}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: space[2],
            minHeight: 44,
            paddingHorizontal: space[3],
            borderRadius: radius.md,
            backgroundColor: c.blueSoft,
          }}
        >
          <Icon name="sliders" size={20} color={c.blue} />
          <DText variant="bodyStrong" color="blue">
            {t("Date Filter")}
          </DText>
        </Press>
        {hasFilter && (
          <Press
            onPress={() => {
              setDateFilter({ endDate: "", startDate: "" });
              refetchDeafult({
                startDate: "",
                endDate: "",
              });
            }}
            accessibilityRole="button"
            hitSlop={8}
            pressedStyle={{ opacity: 0.7 }}
            style={{ flexDirection: "row", alignItems: "center", gap: space[1] }}
          >
            <Icon name="close" size={18} color={c.danger} />
            <DText variant="caption" color="inkMuted">
              {t("Clear Filters")}
            </DText>
          </Press>
        )}
      </View>
      {isDateFilterVisible && (
        <Card style={{ marginTop: space[3], gap: space[3] }}>
          <Calendar
            enableSwipeMonths={true}
            initialDate={""}
            onDayPress={(day: DateData) => handleDayPress(day)}
            markedDates={{
              ...datesBeGetter,
            }}
            markingType="period"
            theme={{
              backgroundColor: c.surfaceRaised,
              calendarBackground: c.surfaceRaised,
              arrowColor: c.blue,
              dayTextColor: c.ink,
              monthTextColor: c.ink,
              textDisabledColor: c.inkMuted,
              textSectionTitleColor: c.inkMuted,
              todayTextColor: c.blue,
            }}
          />
          <Button
            block
            variant="primary"
            label={isFiltering ? t("Please Wait") : t("Apply Filter")}
            loading={isFiltering}
            onPress={() => handleFilterSubmit()}
          />
        </Card>
      )}
    </View>
  );
}
