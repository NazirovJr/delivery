// Core
import { useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Components
import ProfileHeader from "../../screen-components/profile/header";
import ProfileMain from "../../screen-components/profile/view/main";

// Types & Interfaces
import { SheetRibbon, radius, space, useDastras } from "@/lib/ui/dastras";
import { TRiderProfileBottomBarBit } from "@/lib/utils/types/rider";
import ReactNativeModal from "react-native-modal";
import DrivingLicenseForm from "../../screen-components/profile/forms/liecense";
import VehiclePlateForm from "../../screen-components/profile/forms/vehicle";

export default function ComponentName() {
  // States
  const [isFormOpened, setIsFormOpened] =
    useState<TRiderProfileBottomBarBit>(null);

  // Hooks
  const { c, shadow } = useDastras();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <FlatList
        style={{ flex: 1, backgroundColor: c.surface }}
        contentContainerStyle={{ flexGrow: 1 }}
        data={[
          <ProfileHeader />,
          <ProfileMain
            isFormOpened={isFormOpened}
            setIsFormOpened={setIsFormOpened}
          />,
        ]}
        renderItem={(item) => {
          return item.item;
        }}
      />
      {isFormOpened !== null && (
        <ReactNativeModal
          isVisible={isFormOpened !== null}
          animationIn={"slideInUp"}
          animationOut={"slideOutDown"}
          onBackdropPress={() => {
            setIsFormOpened(null);
          }}
          style={{ margin: 0, justifyContent: "flex-end" }}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={[
              {
                width: "100%",
                maxHeight: "80%",
                backgroundColor: c.surfaceRaised,
                borderTopLeftRadius: radius.lg,
                borderTopRightRadius: radius.lg,
                paddingHorizontal: space[4],
                paddingTop: space[4],
                paddingBottom: insets.bottom,
                overflow: "hidden",
              },
              shadow.float,
            ]}
          >
            <SheetRibbon />
            {isFormOpened === "LICENSE_FORM" && (
              <DrivingLicenseForm setIsFormOpened={setIsFormOpened} />
            )}
            {isFormOpened === "VEHICLE_FORM" && (
              <VehiclePlateForm setIsFormOpened={setIsFormOpened} />
            )}
          </KeyboardAvoidingView>
        </ReactNativeModal>
      )}
    </View>
  );
}
