import { useMutation } from "@apollo/client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, View } from "react-native";

import { FILE_COMPLAINT, RATE_ORDER } from "@/lib/apollo/mutations/order.mutation";
import { MY_COMPLAINTS } from "@/lib/apollo/queries/rating.query";
import { Button, DText } from "@/lib/ui/dastras";
import type { IOrder } from "@/lib/utils/interfaces/order.interface";
import {
  ABOUT_LABELS,
  complaintTargets,
  formatRatingSummary,
  RATE_TARGET_TITLES,
  ratableTargets,
  ratedBy,
  type RateTarget,
} from "@/lib/utils/ratings";

import { ComplaintSheet } from "./ComplaintSheet";
import { RateSheet } from "./RateSheet";
import { StarRating } from "./StarRating";

const RATE_ORDER_TARGETS: RateTarget[] = ["RIDER", "CUSTOMER"];

// Grades already given, "Rate ..." buttons for the rest, and the complaint action.
export function OrderFeedback({ order }: { order: IOrder }) {
  const { t } = useTranslation();
  const [rateTarget, setRateTarget] = useState<RateTarget | null>(null);
  const [complainOpen, setComplainOpen] = useState(false);
  const delivered = order.orderStatus === "DELIVERED";

  const [rateOrder, { loading: rating }] = useMutation(RATE_ORDER, {
    update(cache, { data }) {
      const rated = data?.rateOrder;
      if (!rated) return;
      cache.modify({
        id: cache.identify({ __typename: "Order", _id: order._id }),
        fields: { canRate: () => rated.canRate, myRatings: () => rated.myRatings },
      });
    },
    onCompleted: () => setRateTarget(null),
    onError: (e) => Alert.alert(e.message),
  });

  const [fileComplaint, { loading: complaining }] = useMutation(FILE_COMPLAINT, {
    refetchQueries: [MY_COMPLAINTS],
    onCompleted: () => {
      setComplainOpen(false);
      Alert.alert(t("Complaint sent, the office will review it"));
    },
    onError: (e) => Alert.alert(e.message),
  });

  const given = RATE_ORDER_TARGETS.map((target) => ({ target, mine: ratedBy(order.myRatings, target) })).filter(
    (r) => r.mine,
  );
  const toRate = delivered ? ratableTargets(order.canRate) : [];

  const summaries = [
    { target: "RIDER", text: formatRatingSummary(order.riderRating) },
    { target: "CUSTOMER", text: formatRatingSummary(order.customerRating) },
  ].filter((s) => s.text);

  return (
    <View style={{ gap: 12 }}>
      {summaries.map(({ target, text }) => (
        <DText key={target} variant="caption" color="inkMuted">
          {t(ABOUT_LABELS[target as RateTarget])}: {text}
        </DText>
      ))}
      {given.map(({ target, mine }) => (
        <View key={target} className="flex-row items-center justify-between">
          <DText variant="caption" color="inkMuted">
            {t(ABOUT_LABELS[target])}
          </DText>
          <StarRating value={mine?.stars ?? 0} size={20} />
        </View>
      ))}
      {toRate.map((target) => (
        <Button
          key={target}
          label={t(RATE_TARGET_TITLES[target])}
          variant="secondary"
          icon="star"
          block
          onPress={() => setRateTarget(target)}
        />
      ))}
      <Button label={t("Complain")} variant="ghost" block onPress={() => setComplainOpen(true)} />

      {rateTarget && (
        <RateSheet
          key={rateTarget}
          target={rateTarget}
          loading={rating}
          onClose={() => setRateTarget(null)}
          onSubmit={(target, stars, comment) =>
            rateOrder({ variables: { orderId: order._id, target, stars, comment } })
          }
        />
      )}
      {complainOpen && (
        <ComplaintSheet
          visible
          loading={complaining}
          targets={complaintTargets(!!order.rider?._id)}
          onClose={() => setComplainOpen(false)}
          onSubmit={(about, category, text) =>
            fileComplaint({ variables: { orderId: order._id, about, category, text } })
          }
        />
      )}
    </View>
  );
}
