import { IStoreTransaction } from "@/lib/utils/interfaces/rider.interface";
import { Card, DText, Icon, IconName, StatusPill, formatPrice, useDastras } from "@/lib/ui/dastras";
import { useTranslation } from "react-i18next";
import { formatDate } from "@/lib/utils/methods/date-time";
import { View } from "react-native";

export default function RecentTransaction({
  transaction,
}: {
  transaction: IStoreTransaction;
  isLast: boolean;
}) {
  const { c } = useDastras();
  const { t } = useTranslation();

  const date = new Date(transaction.createdAt);
  const cancelled = transaction.status === "CANCELLED";
  const icon: IconName = cancelled ? "close" : "cash";
  const tone = cancelled ? "danger" : transaction.status === "REQUESTED" ? "saffron" : "blue";
  return (
    <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 8 }}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: cancelled ? c.dangerSoft : c.blueSoft,
        }}
      >
        <Icon name={icon} size={20} color={cancelled ? c.danger : c.blue} />
      </View>
      <View style={{ flex: 1, gap: 4, alignItems: "flex-start" }}>
        <StatusPill label={t(transaction.status)} tone={tone} />
        <DText variant="caption" color="inkMuted">
          {formatDate(date)}
        </DText>
      </View>
      <DText variant="price">{formatPrice(transaction?.amountTransferred ?? 0)}</DText>
    </Card>
  );
}
