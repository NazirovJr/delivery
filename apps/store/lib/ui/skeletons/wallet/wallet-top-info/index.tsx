import { useDastras } from "@/lib/ui/dastras";
// Hooks

// Moti
import { MotiView } from "moti";
import { Skeleton } from "moti/skeleton";
export default function WalletTopInfoSkeleton() {
  // Hooks
  const { c, scheme } = useDastras();
  return (
    <MotiView
      transition={{
        type: "timing",
      }}
      className="w-full  items-center justify-center gap-4 p-12"
      animate={{ backgroundColor: c.surface }}
    >
      <Skeleton colorMode={scheme} width={170} />
      <Skeleton colorMode={scheme} width={250} />
      <Skeleton
        colorMode={scheme}
        width={320}
        height={50}
        radius={100}
      />
    </MotiView>
  );
}
