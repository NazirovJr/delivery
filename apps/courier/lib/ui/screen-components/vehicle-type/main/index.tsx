/* eslint-disable @typescript-eslint/no-require-imports */
import { EDIT_RIDER } from "@/lib/apollo/mutations/rider.mutation";
import { RIDER_PROFILE } from "@/lib/apollo/queries";
import { Button, OptionRow, useDastras } from "@/lib/ui/dastras";
import { useUserContext } from "@/lib/context/global/user.context";
import { FlashMessageComponent } from "@/lib/ui/useable-components";
import { VEHICLE_TYPE } from "@/lib/utils/constants";
import { useMutation } from "@apollo/client";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FlatList, View } from "react-native";

export default function VehicleTypeMainScreen() {
  // Context
  const { dataProfile } = useUserContext();

  // Hooks
  const { c } = useDastras();
  const { t } = useTranslation();

  // State
  const [selectedCode, setSelectedCode] = useState<string>(
    VEHICLE_TYPE.find((vt) => vt.code === dataProfile?.vehicleType)?.code || "",
  );

  // API Hook
  const [mutate, { loading: mutationLoading }] = useMutation(EDIT_RIDER, {
    refetchQueries: [
      { query: RIDER_PROFILE, variables: { id: dataProfile?._id } },
    ],
  });

  // Form Submission
  const onHandlerSubmit = () => {
    mutate({
      variables: {
        riderInput: {
          _id: dataProfile?._id,
          name: dataProfile?.name, //
          username: dataProfile?.username,
          phone: dataProfile?.phone?.toString(),
          zone: dataProfile?.zone?._id,
          vehicleType: selectedCode,
          available: dataProfile?.available,
        },
      },
      onCompleted: () => {
        FlashMessageComponent({
          message: t("Vehicle Type has been updated successfully"),
        });
      },
      onError: (error) => {
        FlashMessageComponent({
          message:
            error.graphQLErrors[0]?.message ?? t("Please try again later"),
        });
      },
    });
  };

  return (
    <View className="flex-1" style={{ backgroundColor: c.surface }}>
      <FlatList
        data={VEHICLE_TYPE}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        renderItem={({ item }) => (
          <OptionRow
            title={t(item.label)}
            icon={
              item.code === "car" || item.code === "pickup_truck"
                ? "parcel"
                : "scooter"
            }
            checked={item.code === selectedCode}
            onPress={() => setSelectedCode(item.code)}
          />
        )}
        extraData={selectedCode}
      />

      <View className="px-4 pb-6">
        <Button
          label={t("Update")}
          variant="primary"
          size="lg"
          block
          loading={mutationLoading}
          onPress={() => onHandlerSubmit()}
        />
      </View>
    </View>
  );
}
