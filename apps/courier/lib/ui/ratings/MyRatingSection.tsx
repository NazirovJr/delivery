import { useQuery } from "@apollo/client";
import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { fmtDate } from "@dastras/core";
import { MY_COMPLAINTS, RIDER_MY_RATING } from "@/lib/apollo/queries/rider.query";
import { Card, DText, SectionHead, StatusPill, space } from "@/lib/ui/dastras";
import {
  ABOUT_LABELS,
  AUTHOR_ROLE_LABELS,
  CATEGORY_LABELS,
  COMPLAINT_STATUS_LABELS,
  type ComplaintAbout,
  type ComplaintCategory,
} from "@/lib/utils/ratings";

import { StarRating } from "./StarRating";

// Profile blocks: the courier's own grade with the latest reviews, and the complaints they filed.
export function MyRatingSection() {
  const { t } = useTranslation();
  const { data } = useQuery(RIDER_MY_RATING, { fetchPolicy: "cache-and-network" });
  const { data: complaints } = useQuery(MY_COMPLAINTS, { variables: { limit: 20 }, fetchPolicy: "cache-and-network" });
  const rating = data?.riderMyRating;
  const filed = complaints?.myComplaints ?? [];

  return (
    <View style={{ width: "100%", paddingHorizontal: space[4], gap: space[3], paddingBottom: space[6] }}>
      <SectionHead title={t("My rating")} />
      <Card>
        {rating && rating.count > 0 ? (
          <View style={{ gap: space[3] }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
              <DText variant="h2">{(rating.average ?? 0).toFixed(1)}</DText>
              <StarRating value={Math.round(rating.average ?? 0)} size={22} />
              <DText variant="caption" color="inkMuted">
                {t("{{n}} ratings", { n: rating.count })}
              </DText>
            </View>
            {rating.reviews.map((r, i) => (
              <View key={i} style={{ gap: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <StarRating value={r.stars} size={16} />
                  <DText variant="caption" color="inkMuted">
                    {t(AUTHOR_ROLE_LABELS[r.authorRole] ?? r.authorRole)}
                    {r.createdAt ? `, ${fmtDate(r.createdAt)}` : ""}
                  </DText>
                </View>
                {!!r.comment && <DText variant="body">{r.comment}</DText>}
              </View>
            ))}
          </View>
        ) : (
          <DText color="inkMuted">{t("No ratings yet")}</DText>
        )}
      </Card>

      <SectionHead title={t("My complaints")} />
      {filed.length === 0 ? (
        <Card>
          <DText color="inkMuted">{t("No complaints")}</DText>
        </Card>
      ) : (
        filed.map((k) => (
          <Card key={k._id}>
            <View style={{ gap: space[1] }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <DText variant="bodyStrong">
                  {t(ABOUT_LABELS[k.about as ComplaintAbout] ?? k.about)}
                  {": "}
                  {t(CATEGORY_LABELS[k.category as ComplaintCategory] ?? k.category)}
                </DText>
                <StatusPill
                  label={t(COMPLAINT_STATUS_LABELS[k.status] ?? k.status)}
                  tone={k.status === "closed" ? "neutral" : "saffron"}
                />
              </View>
              <DText variant="caption" color="inkMuted">
                {k.orderId ? `#${k.orderId}` : ""}
                {k.createdAt ? ` ${fmtDate(k.createdAt)}` : ""}
              </DText>
              <DText>{k.text}</DText>
              {!!k.resolution && (
                <DText variant="bodyStrong">
                  {t("Office decision")}: {k.resolution}
                </DText>
              )}
            </View>
          </Card>
        ))
      )}
    </View>
  );
}
