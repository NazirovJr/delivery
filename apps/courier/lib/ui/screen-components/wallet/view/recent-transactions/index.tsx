// Interfaces
import { IRiderTransaction } from "@/lib/utils/interfaces/rider.interface";
import { useTranslation } from "react-i18next";
import { formatDate } from "@/lib/utils/methods/date-time";

// Core
import { View } from "react-native";
import { DText, Icon, formatPrice, useDastras } from "@/lib/ui/dastras";

export default function RecentTransaction({
  transaction,
  isLast,
}: {
  transaction: IRiderTransaction;
  isLast: boolean;
}) {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();

  // Constants
  const date = new Date(transaction.createdAt ?? "");
  const cancelled = transaction.status === "CANCELLED";
  const pending = transaction.status === "REQUESTED";

  return (
    <View
      className="flex flex-row justify-between items-center p-4 w-full gap-3"
      style={{
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: c.line,
      }}
    >
      <View className="flex flex-row gap-3 items-center" style={{ flex: 1 }}>
        <View
          className="w-11 h-11 rounded-xl items-center justify-center"
          style={{
            backgroundColor: cancelled
              ? c.dangerSoft
              : pending
                ? c.saffronSoft
                : c.blueSoft,
          }}
        >
          <Icon
            name={cancelled ? "close" : pending ? "clock" : "cash"}
            size={22}
            color={cancelled ? c.danger : pending ? c.ink : c.blue}
          />
        </View>
        <View style={{ flex: 1 }}>
          <DText variant="bodyStrong">{t(transaction.status ?? "")}</DText>
          <DText variant="caption" color="inkMuted">
            {formatDate(date)}
          </DText>
        </View>
      </View>
      <DText variant="price" color={cancelled ? "danger" : "ink"}>
        {formatPrice(Number(transaction?.amountTransferred) || 0)}
      </DText>
    </View>
  );
}
