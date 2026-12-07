// Moti
import { MotiView } from "moti";

// Components
import EarningHeadingSkeleton from "./earning-heading";
import EarningStackSkeleton from "./earning-stack";
import EarningTopChartSkeleton from "./earning-top-chart";

// Hooks
import { useDastras } from "@/lib/ui/dastras";

export default function EarningScreenMainLoading() {
  // Hooks
  const { c } = useDastras();
  return (
    <MotiView
      className="flex flex-col justify-between items-center"
      style={{ backgroundColor: c.surface }}
    >
      <EarningTopChartSkeleton />
      <EarningHeadingSkeleton />
      <MotiView>
        {[...Array(5)].map((_, index) => (
          <EarningStackSkeleton key={index} />
        ))}
      </MotiView>
    </MotiView>
  );
}
