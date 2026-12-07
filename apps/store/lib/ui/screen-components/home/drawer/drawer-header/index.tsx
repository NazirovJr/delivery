import { UPDATE_AVAILABILITY } from "@/lib/apollo/mutations/store.mutation";
import { STORE_PROFILE } from "@/lib/apollo/queries";
import { useUserContext } from "@/lib/context/global/user.context";
import { DText, useDastras } from "@/lib/ui/dastras";
import SpinnerComponent from "@/lib/ui/useable-components/spinner";
import CustomSwitch from "@/lib/ui/useable-components/switch-button";
import { IStoreProfile } from "@/lib/utils/interfaces";
import { MutationTuple, useMutation } from "@apollo/client";
import { useTranslation } from "react-i18next";
import { Image, View } from "react-native";
import { showMessage } from "react-native-flash-message";

const CustomDrawerHeader = () => {
  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();
  const { dataProfile, userId, refetchProfile, loadingProfile } =
    useUserContext();

  // Queries
  const [toggleAvailablity, { loading }] = useMutation(UPDATE_AVAILABILITY, {
    refetchQueries: [
      { query: STORE_PROFILE, variables: { restaurantId: userId } },
    ],
    onCompleted: () => {
      if (refetchProfile) {
        refetchProfile();
      }
    },
    onError: (error) => {
      showMessage({
        message:
          error?.graphQLErrors[0]?.message ||
          error?.networkError?.message ||
          error?.networkError?.message ||
          t("Unable to update availability"),
      });
    },
  }) as MutationTuple<IStoreProfile | undefined, { restaurantId: string }>;

  // Handlers
  async function handleToggleAvailability() {
    try {
      await toggleAvailablity({ variables: { restaurantId: userId ?? "" } });
    } catch {
      // Apollo onError displays the failure.
    }
  }

  return (
    <View
      className="w-full min-h-[150px] flex-row justify-between p-4 pt-8"
      style={{ backgroundColor: c.surfaceRaised, borderBottomWidth: 1, borderBottomColor: c.line }}
    >
      <View className="justify-between flex-1">
        <View
          className="w-[54px] h-[54px] rounded-full items-center justify-center overflow-hidden"
          style={{ backgroundColor: c.blueSoft }}
        >
          {dataProfile?.logo ? (
            <Image
              source={{ uri: dataProfile.logo }}
              width={100}
              height={100}
              resizeMode="cover"
            />
          ) : (
            <DText variant="h3" color="blue">
              {(() => {
                const name = dataProfile?.name;
                if (!name || typeof name !== "string") return "JS";

                const nameParts = name.split(" ");
                const firstInitial =
                  nameParts[0]?.substring(0, 1)?.toUpperCase() || "";
                const secondInitial =
                  nameParts[1]?.substring(0, 1)?.toUpperCase() || "";

                return firstInitial + secondInitial || "JS";
              })()}
            </DText>
          )}
        </View>
        <View className="flex-1 pr-2 pt-3">
          <DText variant="h3" numberOfLines={2} ellipsizeMode="tail">
            {dataProfile?.name ?? t("store name")}
          </DText>
          {/* <Text
        className="font-medium"
        style={{
          color: appTheme.secondaryTextColor,
        }}
          >
        {dataProfile?._id?.substring(0, 9)?.toUpperCase() ?? t("store id")}
          </Text> */}
        </View>
      </View>

      <View className="items-end justify-end gap-2">
        <DText variant="caption" color="inkMuted">
          {t("Availability")}
        </DText>
        {loading || loadingProfile ? (
          <SpinnerComponent color={c.inkMuted} height={10} />
        ) : (
          <CustomSwitch
            value={!!dataProfile?.isAvailable}
            isDisabled={loading}
            onToggle={handleToggleAvailability}
          />
        )}
        <DText variant="caption" color={dataProfile?.isAvailable ? "blue" : "inkMuted"}>
          {dataProfile?.isAvailable ? t("available") : t("notAvailable")}
        </DText>
      </View>
    </View>
  );
};

export default CustomDrawerHeader;
