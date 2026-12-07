import { useDastras } from "@/lib/ui/dastras";
// Moti
import { MotiView } from "moti";

// Components
import WalletHeadingSkeleton from "./wallet-heading";
import WalletRecentTransactionSkeleton from "./wallet-recent-transactions";
import WalletTopInfoSkeleton from "./wallet-top-info";

// Hooks

export default function WalletScreenMainLoading() {
  // Hooks
  const { c } = useDastras();
  return (
    <MotiView
      className="flex flex-co justify-evenly h-full w-full"
      style={{ backgroundColor: c.surface }}
    >
      <WalletTopInfoSkeleton />
      <WalletHeadingSkeleton />
      <WalletRecentTransactionSkeleton />
    </MotiView>
  );
}
