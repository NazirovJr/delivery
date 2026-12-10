/* eslint-disable @typescript-eslint/no-require-imports */
import { useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import useOrderDetail from "@/lib/hooks/useOrderDetails";
import { useDastras } from "@/lib/ui/dastras";
import WelldoneComponent from "@/lib/ui/useable-components/well-done";

import { OrderMap } from "./order-map";
import { OrderSheet } from "./order-sheet";

export default function OrderDetailScreen() {
  const { c } = useDastras();
  const { restaurantAddressPin, deliveryAddressPin, GOOGLE_MAPS_KEY, setDistance, setDuration, order, tab, locationPin } =
    useOrderDetail();
  const [orderId, setOrderId] = useState("");

  if (!order) return null;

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
