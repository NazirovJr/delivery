import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";

import { DText, Icon, useDastras } from "@/lib/ui/dastras";

export const InstructionCard = ({
  instructions,
  compact = false,
}: {
  instructions?: string;
  compact?: boolean;
}) => {
  const { c } = useDastras();
  const { t } = useTranslation();
  const content = instructions?.trim();

  if (!content) return null;

  return (
    <View
      style={{
        alignItems: "flex-start",
        backgroundColor: c.blueSoft,
        borderRadius: 12,
        flexDirection: "row",
        gap: compact ? 8 : 10,
        marginTop: compact ? 8 : 12,
        padding: compact ? 10 : 12,
      }}
    >
      <Icon name="document" size={compact ? 16 : 18} color={c.blue} />
      <View style={{ flex: 1 }}>
        <DText variant="label" color="blue">
          {t("Special Instructions")}
        </DText>
        <DText variant="body" style={{ marginTop: 2 }}>
          {content}
        </DText>
      </View>
    </View>
  );
};

export const AmountRow = ({
  emphasized = false,
  label,
  value,
}: {
  emphasized?: boolean;
  label: string;
  value: string;
}) => {
  const { c } = useDastras();

  return (
    <View
      style={[
        styles.amountRow,
        emphasized && {
          borderColor: c.line,
          borderTopWidth: StyleSheet.hairlineWidth,
          marginTop: 6,
          paddingTop: 14,
        },
      ]}
    >
      <DText
        variant={emphasized ? "h3" : "body"}
        color={emphasized ? "ink" : "inkMuted"}
        style={{ flex: 1 }}
      >
        {label}
      </DText>
      <DText
        variant={emphasized ? "price" : "bodyStrong"}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        numberOfLines={1}
        style={{ flexShrink: 1, fontVariant: ["tabular-nums"], marginStart: 16, textAlign: "right" }}
      >
        {value}
      </DText>
    </View>
  );
};

export const styles = StyleSheet.create({
  actionRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 24,
    width: "100%",
  },
  amountRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 30,
  },
  amountSection: {
    gap: 4,
    marginTop: 8,
    paddingTop: 8,
  },
  autoDeclineRow: {
    alignItems: "center",
    marginTop: 14,
  },
  card: {
    marginHorizontal: 16,
    marginVertical: 8,
  },
  detailLine: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    minHeight: 24,
  },
  detailsButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    flexDirection: "row",
    gap: 4,
    justifyContent: "center",
    minHeight: 44,
  },
  detailsContent: {
    gap: 4,
    paddingBottom: 6,
  },
  fulfillmentIcon: {
    alignItems: "center",
    borderRadius: 12,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  fulfillmentSection: {
    alignItems: "center",
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 12,
    marginTop: 18,
    paddingTop: 18,
  },
  headerRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  itemContent: {
    flex: 1,
    minWidth: 0,
  },
  itemHeadingRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  itemImage: {
    borderRadius: 12,
    height: 68,
    overflow: "hidden",
    width: 68,
  },
  itemImagePlaceholder: {
    left: 22,
    position: "absolute",
    top: 22,
  },
  itemRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    paddingVertical: 14,
  },
  actionButton: {
    flex: 1,
  },
  sectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 22,
  },
  statusBadge: {
    alignItems: "center",
    borderRadius: 999,
    justifyContent: "center",
    minHeight: 28,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  timerRow: {
    alignItems: "flex-start",
    marginStart: -5,
  },
});
