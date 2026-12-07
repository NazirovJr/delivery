// Hooks
import { useDastras } from "@/lib/ui/dastras";

// Moti
import { MotiView } from "moti";
import { Skeleton } from "moti/skeleton";

export default function EarningTopChartSkeleton() {
  // Hooks
  const { c, scheme } = useDastras();
  return (
    <MotiView
      className="h-[40%] flex flex-row w-[95%] p-2 justify-between items-end"
      style={{ backgroundColor: c.surface }}
    >
      <Skeleton width={60} height={80} colorMode={scheme} />
      <Skeleton width={60} height={170} colorMode={scheme} />
      <Skeleton width={60} height={190} colorMode={scheme} />
      <Skeleton width={60} height={30} colorMode={scheme} />
      <Skeleton width={60} height={80} colorMode={scheme} />
    </MotiView>
  );
}
