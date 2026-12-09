import { useQuery } from "@apollo/client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { RefreshControl, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { fmtDate } from "@dastras/core";
import { MY_COMPLAINTS, STORE_COURIER_REVIEWS } from "@/lib/apollo/queries/rating.query";
import { Card, Chip, ChipRow, DText, StatusPill, space, useDastras } from "@/lib/ui/dastras";
import { StarRating } from "@/lib/ui/ratings/StarRating";
import {
  ABOUT_LABELS,
  AUTHOR_ROLE_LABELS,
  CATEGORY_LABELS,
  COMPLAINT_STATUS_LABELS,
  type ComplaintAbout,
  type ComplaintCategory,
} from "@/lib/utils/ratings";

type Tab = "couriers" | "complaints";

function CourierReviews() {
  const { t } = useTranslation();
  const { data, loading, refetch } = useQuery(STORE_COURIER_REVIEWS, { fetchPolicy: "cache-and-network" });
  const rating = data?.storeCourierReviews;

  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[3] }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => refetch()} />}
    >
      {rating && rating.count > 0 ? (
        <>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[3] }}>
              <DText variant="h2">{(rating.average ?? 0).toFixed(1)}</DText>
              <StarRating value={Math.round(rating.average ?? 0)} size={22} />
              <DText variant="caption" color="inkMuted">
                {t("{{n}} ratings", { n: rating.count })}
              </DText>
            </View>
          </Card>
          {rating.reviews.map((r, i) => (
            <Card key={i}>
              <View style={{ gap: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <StarRating value={r.stars} size={16} />
                  <DText variant="caption" color="inkMuted">
                    {t(AUTHOR_ROLE_LABELS[r.authorRole] ?? r.authorRole)}
                    {r.createdAt ? `, ${fmtDate(r.createdAt)}` : ""}
                  </DText>
                </View>
                {!!r.comment && <DText>{r.comment}</DText>}
              </View>
            </Card>
          ))}
        </>
      ) : (
        <DText color="inkMuted" align="center" style={{ marginTop: space[6] }}>
          {t("No ratings yet")}
        </DText>
      )}
    </ScrollView>
  );
}

function MyComplaints() {
  const { t } = useTranslation();
  const { data, loading, refetch } = useQuery(MY_COMPLAINTS, {
    variables: { limit: 30 },
    fetchPolicy: "cache-and-network",
  });
  const filed = data?.myComplaints ?? [];

  return (
    <ScrollView
      contentContainerStyle={{ padding: space[4], gap: space[3] }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => refetch()} />}
    >
      {filed.length === 0 ? (
        <DText color="inkMuted" align="center" style={{ marginTop: space[6] }}>
          {t("No complaints")}
        </DText>
      ) : (
        filed.map((k) => (
          <Card key={k._id}>
            <View style={{ gap: space[1] }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <DText variant="bodyStrong" style={{ flex: 1 }}>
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
    </ScrollView>
  );
}

// Grades the couriers gave the store, and the complaints the store filed.
export default function ReviewsScreen() {
  const { c } = useDastras();
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>("couriers");

  return (
    <SafeAreaView edges={["bottom", "right", "left"]} style={{ flex: 1, backgroundColor: c.surface }}>
      <ChipRow style={{ paddingHorizontal: space[4], paddingTop: space[3] }}>
        <Chip label={t("From couriers")} selected={tab === "couriers"} onPress={() => setTab("couriers")} />
        <Chip label={t("My complaints")} selected={tab === "complaints"} onPress={() => setTab("complaints")} />
      </ChipRow>
      {tab === "couriers" ? <CourierReviews /> : <MyComplaints />}
    </SafeAreaView>
  );
}
