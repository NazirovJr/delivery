import { useContext, useEffect, useLayoutEffect, useState } from "react";

import { useNavigation } from "@react-navigation/native";

import getEnvVars from "@/environment";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useLocationValue } from "../context/global/location.context";
import { Icon, Press, useDastras } from "../ui/dastras";
import { getPickupPoint, isErrand } from "../utils/errand";
import { resolveDetailOrder } from "../utils/order-lookup";
import UserContext from "../context/global/user.context";

const useOrderDetail = () => {
  // Hooks
  const { c } = useDastras();
  const navigation = useNavigation();
  const router = useRouter();
  const params = useLocalSearchParams<{ itemId?: string; tab?: string }>();
  const [tab] = useState(params?.tab);
  const [orderID] = useState(params?.itemId);
  const { assignedOrders, loadingAssigned } = useContext(UserContext);
  // Resolve the order from the cached assignedOrders by id (only itemId + tab
  // are passed as route params). Seed the initial value synchronously so the
  // screen renders with data on first paint when the cache is already warm.
  const [order, setOrder] = useState(() =>
    assignedOrders?.find((o) => o._id === params?.itemId),
  );
  const { GOOGLE_MAPS_KEY } = getEnvVars();
  const { location } = useLocationValue();

  const [distance, setDistance] = useState<number | null>(null);
  const [duration, setDuration] = useState<number | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: null,
      headerTitle: null,
      headerLeft: () => (
        <Press
          onPress={() => router.replace("/(tabs)/home/orders")}
          hitSlop={8}
          accessibilityRole="button"
        >
          <Icon name="chevron-left" size={24} color={c.ink} />
        </Press>
      ),
    });
  }, [navigation, router, c]);

  useEffect(() => {
    if (!loadingAssigned) {
      setOrder((previous) => resolveDetailOrder(previous, assignedOrders, orderID));
    }
  }, [loadingAssigned, assignedOrders, orderID]);
  const deliveryAddressPin = {
    label: "Delivery Address",
    location: {
      latitude: Number(order?.deliveryAddress?.location?.coordinates?.[1]) || 0,
      longitude: Number(order?.deliveryAddress?.location?.coordinates?.[0]) || 0,
    },
  };
  // For errands this is the errand's own pickup point; without one the location is absent (consumers check it).
  const errandPin = order && isErrand(order) ? getPickupPoint(order).location : undefined;
  const restaurantAddressPin = {
    label: order && isErrand(order) ? "Pickup Address" : "Restaurant Address",
    location: (order && isErrand(order)
      ? errandPin
      : {
          latitude: Number(order?.restaurant?.location?.coordinates?.[1]) || 0,
          longitude: Number(order?.restaurant?.location?.coordinates?.[0]) || 0,
        }) as { latitude: number; longitude: number },
  };
  const locationPin = {
    label: "Current Location",
    location: {
      latitude: +location?.latitude || 0,
      longitude: +location?.longitude || 0,
    },
  };

  return {
    locationPin,
    restaurantAddressPin,
    deliveryAddressPin,
    GOOGLE_MAPS_KEY,
    distance,
    setDistance,
    duration,
    setDuration,
    loadingAssigned,
    navigation,
    orderID,
    order,
    tab,
  };
};

export default useOrderDetail;
