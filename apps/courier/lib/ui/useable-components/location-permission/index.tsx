import { useLocationContext } from "@/lib/context/global/location.context";
import { ILocationPermissionComponentProps } from "@/lib/utils/interfaces";
import * as Location from "expo-location";
import { ReactNode, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, AppState, Linking, View } from "react-native";
import Modal from "react-native-modal";
import { Button, DText, Icon, radius, space, useDastras } from "@/lib/ui/dastras";

export default function LocationPermissionComponent({
  children,
}: ILocationPermissionComponentProps) {
  // Hooks
  const { t } = useTranslation();
  const {
    setLocationPermission,
    isBackgroundLocationDisclosureVisible,
    requestBackgroundLocationPermission,
    dismissBackgroundLocationDisclosure,
  } = useLocationContext();

  // States
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [isLoading, setLoading] = useState(false);
  const [isBackgroundPermissionLoading, setBackgroundPermissionLoading] =
    useState(false);

  const getLocationPermission = useCallback(async () => {
    setLoading(true);
    const { status } = await Location.getForegroundPermissionsAsync();
    setLoading(false);
    if (status === "granted") {
      setLocationPermission(true);
      setIsModalVisible(false);
    } else {
      setIsModalVisible(true);
    }
  }, [setLocationPermission]);

  const LocationAlert = async () => {
    Alert.alert(
      t("Location access"),
      t(
        "Location permissions are required to use this app Kindly open settings to allow location access",
      ),
      [
        {
          text: t("Open settings"),
          onPress: async () => {
            await Linking.openSettings();
          },
        },
      ],
    );
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status === "granted") {
      setLocationPermission(true);
      setIsModalVisible(false);
    }
  };

  const askLocationPermission = async () => {
    setLoading(true);
    const { status, canAskAgain } =
      await Location.getForegroundPermissionsAsync();
    setLoading(false);
    if (status === "granted") {
      setLocationPermission(true);
      setIsModalVisible(false);
    }
    if (canAskAgain) {
      setLoading(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      setLoading(false);
      if (status === "granted") {
        setLocationPermission(true);
        setIsModalVisible(false);
      } else {
        LocationAlert();
      }
    } else {
      LocationAlert();
    }
  };

  const allowBackgroundLocation = async () => {
    setBackgroundPermissionLoading(true);
    try {
      await requestBackgroundLocationPermission();
    } catch (error) {
      if (__DEV__) {
        console.log("Unable to request background location permission", error);
      }
      Alert.alert(t("Location access"), t("Please check for permissions"));
    } finally {
      setBackgroundPermissionLoading(false);
    }
  };

  useEffect(() => {
    getLocationPermission();
  }, [getLocationPermission]);

  // Re-check permission when the app returns to the foreground (e.g. after the
  // user grants access in Settings). Checking synchronously right after opening
  // Settings always reads "denied" because the user hasn't acted yet.
  useEffect(() => {
    const subscription = AppState.addEventListener(
      "change",
      async (nextState) => {
        if (nextState !== "active") return;
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status === "granted") {
          setLocationPermission(true);
          setIsModalVisible(false);
        } else {
          setLocationPermission(false);
          setIsModalVisible(true);
        }
      },
    );
    return () => subscription.remove();
  }, [setLocationPermission]);

  return (
    <View style={{ flex: 1 }}>
      {children}

      <Modal isVisible={isModalVisible} coverScreen={false} backdropOpacity={0.5}>
        <PermissionCard
          title={t("Location access for deliveries")}
          text={t(
            "Dastras Courier uses your precise location while you use the app to show your current position and support pickup and delivery navigation.",
          )}
        >
          <Button
            label={t("Continue")}
            variant="primary"
            block
            loading={isLoading}
            onPress={askLocationPermission}
          />
        </PermissionCard>
      </Modal>

      <Modal
        isVisible={isBackgroundLocationDisclosureVisible}
        backdropOpacity={0.65}
        onBackdropPress={dismissBackgroundLocationDisclosure}
        onBackButtonPress={dismissBackgroundLocationDisclosure}
      >
        <PermissionCard
          title={t("Allow background location for live delivery tracking")}
          text={t(
            "Dastras Courier collects and transmits your precise location to the delivery server to enable live delivery tracking for customers and dispatchers during an active delivery, even when the app is not in use. Location sharing starts only after you accept a delivery and stops when the delivery ends or you log out.",
          )}
        >
          <Button
            label={t("Allow delivery tracking")}
            variant="primary"
            block
            loading={isBackgroundPermissionLoading}
            onPress={allowBackgroundLocation}
          />
          <Button
            label={t("Not now")}
            variant="ghost"
            block
            disabled={isBackgroundPermissionLoading}
            onPress={dismissBackgroundLocationDisclosure}
          />
        </PermissionCard>
      </Modal>
    </View>
  );
}

function PermissionCard({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: ReactNode;
}) {
  const { c, shadow } = useDastras();
  return (
    <View
      style={[
        {
          backgroundColor: c.surfaceRaised,
          borderRadius: radius.lg,
          padding: space[6],
          gap: space[3],
          alignItems: "center",
        },
        shadow.float,
      ]}
    >
      <View
        style={{
          width: 56,
          height: 56,
          borderRadius: radius.pill,
          backgroundColor: c.saffronSoft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name="pin" size={28} color={c.ink} />
      </View>
      <DText variant="h3" style={{ textAlign: "center" }}>
        {title}
      </DText>
      <DText variant="body" style={{ textAlign: "center", color: c.inkMuted }}>
        {text}
      </DText>
      <View style={{ alignSelf: "stretch", gap: space[2], marginTop: space[2] }}>
        {children}
      </View>
    </View>
  );
}
