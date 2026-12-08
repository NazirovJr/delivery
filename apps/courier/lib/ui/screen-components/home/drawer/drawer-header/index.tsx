import { useTranslation } from "react-i18next";
import { ActivityIndicator, View } from "react-native";

import { UPDATE_AVAILABILITY } from "@/lib/apollo/mutations/rider.mutation";
import { RIDER_PROFILE } from "@/lib/apollo/queries";
import { useUserContext } from "@/lib/context/global/user.context";
import { AuthContext } from "@/lib/context/global/auth.context";
import { DText, radius, space, useDastras } from "@/lib/ui/dastras";
import CustomSwitch from "@/lib/ui/useable-components/switch-button";
import { IRiderProfile } from "@/lib/utils/interfaces";
import { MutationTuple, useMutation } from "@apollo/client";
import { useContext, useEffect, useState } from "react";
import { isBoolean } from "lodash";
import { logger } from "@dastras/core";

const CustomDrawerHeader = () => {
  // Hook
  const { c } = useDastras();
  const { t } = useTranslation();
  const { dataProfile, loadingProfile } = useUserContext();
  const { logout } = useContext(AuthContext);
  const [isRiderAvailable, setIsRiderAvailable] = useState(false);

  useEffect(() => {
    setIsRiderAvailable(dataProfile?.available || false);
  }, [dataProfile?.available]);

  // Queries
  const [toggleAvailablity, { loading }] = useMutation(UPDATE_AVAILABILITY, {
    refetchQueries: [
      { query: RIDER_PROFILE, variables: { id: dataProfile?._id?.toString() } },
    ],
    // The refetch updates dataProfile, and the effect above syncs the switch
    awaitRefetchQueries: true,
  }) as MutationTuple<IRiderProfile | undefined, { id: string }>;

  const [first, second] = (dataProfile?.name ?? "").split(" ");
  const initials = (first?.[0] ?? "").concat(second?.[0] ?? "").toUpperCase();

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        padding: space[4],
        paddingTop: space[6],
        backgroundColor: c.navy,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          flex: 1,
          alignItems: "center",
          gap: space[3],
          paddingRight: space[3],
        }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: radius.pill,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: c.saffron,
          }}
        >
          <DText variant="bodyStrong" color="onSaffron">
            {initials || "JS"}
          </DText>
        </View>
        <View style={{ flex: 1, justifyContent: "center" }}>
          <DText variant="h3" color="onNavy" numberOfLines={1} ellipsizeMode="tail">
            {dataProfile?.name ?? t("rider name")}
          </DText>
          <DText variant="caption" color="onNavy" style={{ opacity: 0.7 }} numberOfLines={1}>
            {dataProfile?._id.substring(0, 9).toUpperCase() ?? "rider id"}
          </DText>
        </View>
      </View>

      <View style={{ alignItems: "flex-end", justifyContent: "center", gap: space[2] }}>
        <DText variant="caption" color="onNavy" style={{ opacity: 0.7 }}>
          {t("Availability")}
        </DText>
        {loading || loadingProfile ? (
          <ActivityIndicator size="small" color={c.saffron} />
        ) : (
          <CustomSwitch
            value={isRiderAvailable}
            isDisabled={loading}
            onToggle={async () => {
              try {
                if (!dataProfile?._id?.toString()) {
                  await logout();
                  return;
                }

                await toggleAvailablity({
                  variables: { id: dataProfile?._id?.toString() ?? "" },
                });
              } catch (error) {
                logger.error("Toggle availability error:", error);
              }
            }}
          />
        )}

        <DText variant="caption" color="onNavy">
          {isBoolean(dataProfile?.available)
            ? dataProfile?.available
              ? t("Available")
              : t("Not Available")
            : ""}
        </DText>
      </View>
    </View>
  );
};

export default CustomDrawerHeader;
