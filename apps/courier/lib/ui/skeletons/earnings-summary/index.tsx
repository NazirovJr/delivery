// Moti
import { MotiScrollView, MotiView } from "moti";

// Components
import EarningStackSkeleton from "../earnings/earning-stack";
import EarningSummaryHeader from "./earnings-summary-header";

// Hooks
import { useDastras } from "@/lib/ui/dastras";

export default function EarningsSummaryMainLoading() {
  // Hooks
  const { c } = useDastras();
  return (
    <MotiView style={{ backgroundColor: c.surface }}>
      <EarningSummaryHeader />
      <MotiScrollView>
        {[...Array(10)].map((_, index) => {
          return <EarningStackSkeleton key={index} />;
        })}
      </MotiScrollView>
    </MotiView>
  );
}
