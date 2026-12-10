/* eslint-disable @typescript-eslint/no-require-imports */
import { useState } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";

import useOrderDetail from "@/lib/hooks/useOrderDetails";
import { Button, DText, useDastras } from "@/lib/ui/dastras";
import SpinnerComponent from "@/lib/ui/useable-components/spinner";
import WelldoneComponent from "@/lib/ui/useable-components/well-done";

import { OrderMap } from "./order-map";
import { OrderSheet } from "./order-sheet";

export default function OrderDetailScreen() {
  const { c } = useDastras();
  const { t } = useTranslation();
  const router = useRouter();
  const { restaurantAddressPin, deliveryAddressPin, GOOGLE_MAPS_KEY, setDistance, setDuration, order, tab, locationPin, loadingAssigned } =
    useOrderDetail();
  const [orderId, setOrderId] = useState("");

  if (!order) {
    if (loadingAssigned) return <SpinnerComponent />;
    return (
      <View style={{ flex: 1, backgroundColor: c.surface, alignItems: "center", justifyContent: "center", padding: 24, gap: 16 }}>
        <DText variant="body" color="inkMuted" style={{ textAlign: "center" }}>
          {t("Order not found")}
        </DText>
        <Button label={t("Back to orders")} variant="primary" onPress={() => router.replace("/(tabs)/home/orders")} />
      </View>
    );
  }

  return (
    <>
      <GestureHandlerRootView className="flex-1" style={{ backgroundColor: c.surface, height: "100%" }}>
        <OrderMap
          order={order}
          restaurantAddressPin={restaurantAddressPin}
          deliveryAddressPin={deliveryAddressPin}
          GOOGLE_MAPS_KEY={GOOGLE_MAPS_KEY}
          setDistance={setDistance}
          setDuration={setDuration}
          locationPin={locationPin}
        />
        <OrderSheet order={order} tab={tab} restaurantAddressPin={restaurantAddressPin} onDelivered={setOrderId} />
      </GestureHandlerRootView>
      <WelldoneComponent
        orderId={orderId}
        setOrderId={setOrderId}
        canRate={order.canRate}
        status={order?.orderStatus === "DELIVERED" ? "Delivered" : ""}
      />
    </>
  );
}
