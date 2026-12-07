// Core
import { Platform, View } from "react-native";

// Chart
import { BarChart, BarChartPropsType } from "react-native-gifted-charts";

// Kit
import { fontFamily, space, useDastras } from "@/lib/ui/dastras";

export default function EarningsBarChart(props: BarChartPropsType) {
  const { c } = useDastras();
  const axisText = { color: c.inkMuted, fontFamily: fontFamily.medium, fontSize: 11 };
  return (
    <View style={{ marginTop: space[2] }}>
      <BarChart
        barWidth={Platform.OS === "ios" ? 50 : 40}
        noOfSections={7}
        disableScroll={true}
        barBorderRadius={4}
        yAxisThickness={0}
        overflowTop={24}
        xAxisThickness={0}
        yAxisTextStyle={axisText}
        xAxisLabelTextStyle={axisText}
        {...props}
      />
    </View>
  );
}
