// Hooks
import { useDastras } from "@/lib/ui/dastras";

// Moti
import { MotiView } from "moti";
import { Skeleton } from "moti/skeleton";

export default function EarningStackSkeleton() {
  // Hooks
  const { c, scheme } = useDastras();
  return (
    <MotiView
      className="flex flex-row justify-between items-center p-4 w-[95%] mx-auto my-2  border-b-2 w"
      style={{ borderBottomColor: c.line }}
    >
      <MotiView className="flex flex-row gap-2 items-center flex-2">
        <Skeleton width={70} height={30} colorMode={scheme} />
        <Skeleton width={70} height={30} colorMode={scheme} />
      </MotiView>
      <MotiView>
        <Skeleton width={40} height={30} colorMode={scheme} />
      </MotiView>
    </MotiView>
  );
}
