/* eslint-disable @typescript-eslint/no-require-imports */
import BottomSheet, {
  BottomSheetScrollView,
  BottomSheetView,
} from "@gorhom/bottom-sheet";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";

import {
  Alert,
  Animated,
  Dimensions,
  Linking,
  Platform,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import MapView, {
  LatLng,
  MapStyleElement,
  Marker,
  PROVIDER_DEFAULT,
} from "react-native-maps";
import MapViewDirections from "react-native-maps-directions";

// Methods
import { linkToMapsApp } from "@/lib/utils/methods";


// Screen Components
import ItemDetails from "@/lib/ui/screen-components/home/orders/main/item-details";

// Hooks
import useDetails from "@/lib/hooks/useDetail";
import useOrderDetail from "@/lib/hooks/useOrderDetails";

// Context

// UI Components
import {
  RIDER_ORDERS,
  SINGLE_VENDOR_RIDER_ORDERS,
} from "@/lib/apollo/queries";
import { useRiderMode } from "@/lib/context/global/rider-mode.context";
import { useApptheme } from "@/lib/context/global/theme.context";
import { useUserContext } from "@/lib/context/global/user.context";
import {
  useChatNotifications,
  useUnreadChat,
} from "@/lib/context/global/chat-notification.context";
import AccordionItem from "@/lib/ui/useable-components/accordian";
import SpinnerComponent from "@/lib/ui/useable-components/spinner";
import {
  Button,
  DText,
  Icon,
  IconButton,
  IconName,
  OrderTracker,
  SheetRibbon,
  StatusPill,
  formatPrice,
  useDastras,
} from "@/lib/ui/dastras";
import WelldoneComponent from "@/lib/ui/useable-components/well-done";
import { CustomMapStyles } from "@/lib/utils/constants/map";
import { map_styles } from "@/lib/utils/constants/order-details";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RIDER_SERVER_MODES } from "@/lib/mode/rider-mode";
import {
  canDeliverOrderForMode,
  canPickupOrderForMode,
  isNewOrderForMode,
} from "@/lib/utils/order-state";

const { height } = Dimensions.get("window");
const MAX_ROUTE_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 500;
const MAP_EDGE_PADDING = { top: 72, right: 48, bottom: 112, left: 48 };

// Helper function to check if coordinates are valid
// Added to prevent array bounds crashes when using invalid coordinates
const isValidCoordinate = (
  coord?: Partial<LatLng>,
): coord is LatLng => {
  if (!coord) return false;
  return (
    coord.latitude !== undefined &&
    coord.longitude !== undefined &&
    !isNaN(coord.latitude) &&
    !isNaN(coord.longitude) &&
    Math.abs(coord.latitude) <= 90 &&
    Math.abs(coord.longitude) <= 180
  );
};

// 44px map pin: restaurant on raised, courier on saffron, customer on blue.
const MapPin = ({ icon, tone }: { icon: IconName; tone: "raised" | "saffron" | "blue" }) => {
  const { c, shadow } = useDastras();
  const bg = { raised: c.surfaceRaised, saffron: c.saffron, blue: c.blue }[tone];
  const fg = { raised: c.ink, saffron: c.onSaffron, blue: c.onBlue }[tone];
  return (
    <View
      style={[
        {
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: bg,
          borderWidth: 2,
          borderColor: c.surfaceRaised,
        },
        shadow.card,
      ]}
    >
      <Icon name={icon} size={22} color={fg} />
    </View>
  );
};

export default function OrderDetailScreen() {
  // Ref
  const bottomSheetRef = useRef<BottomSheet>(null);
  const mapRef = useRef<MapView>(null);
  const router = useRouter();

  const retryTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const insets = useSafeAreaInsets();

  // Hooks
  const { appTheme, currentTheme } = useApptheme();
  const { c } = useDastras();
  const { t } = useTranslation();
  const { mode } = useRiderMode();
  const riderOrdersQuery =
    mode === RIDER_SERVER_MODES.SINGLE
      ? SINGLE_VENDOR_RIDER_ORDERS
      : RIDER_ORDERS;
  const {
    restaurantAddressPin,
    deliveryAddressPin,
    GOOGLE_MAPS_KEY,
    setDistance,
    setDuration,
    order,
    tab,
    locationPin,
  } = useOrderDetail();
  const { userId } = useUserContext();
  const { markChatRead } = useChatNotifications();
  const unreadChat = useUnreadChat(order?._id ?? "");
  const { mutateAssignOrder, mutateOrderStatus, loadingAssignOrder, loadingOrderStatus } =
    useDetails(order);

  // States
  // customMapStyles is a pure derivation of the active theme — memoize it
  // instead of mirroring it into state via an effect (avoids an extra render).
  const customMapStyles = useMemo<MapStyleElement[]>(
    () => CustomMapStyles(appTheme),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentTheme],
  );
  const [orderId, setOrderId] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const retryCountRef = useRef(0);

  const activeRouteCoordinates = useMemo<LatLng[]>(() => {
    const destination = ["PICKED", "DELIVERED"].includes(
      order?.orderStatus ?? "",
    )
      ? deliveryAddressPin?.location
      : restaurantAddressPin?.location;
    return [locationPin?.location, destination].filter(isValidCoordinate);
  }, [
    deliveryAddressPin?.location,
    locationPin?.location,
    order?.orderStatus,
    restaurantAddressPin?.location,
  ]);

  const fitMapToCoordinates = useCallback(
    (coordinates: LatLng[], animated = true) => {
      const validCoordinates = coordinates.filter(isValidCoordinate);
      if (validCoordinates.length < 2) return;
      mapRef.current?.fitToCoordinates(validCoordinates, {
        edgePadding: MAP_EDGE_PADDING,
        animated,
      });
    },
    [],
  );

  // Ref
  const latitude = useRef(
    new Animated.Value(locationPin.location.latitude),
  ).current;
  const longitude = useRef(
    new Animated.Value(locationPin.location.longitude),
  ).current;
  // Last coordinates the marker was moved to, so we only animate on real changes
  const lastMarkerLocation = useRef<LatLng | null>(null);

  // Handler
  const moveMarker = useCallback((newLocation: LatLng) => {
    // Safety check for valid coordinates before starting animation
    // This prevents trying to animate to invalid coordinates which could cause crashes
    if (!isValidCoordinate(newLocation)) {
      console.warn("Attempted to move marker to invalid location", newLocation);
      return;
    }

    // Use a single animation group to prevent potential race conditions
    // This prevents array index issues by ensuring animations stay in sync
    Animated.parallel([
      Animated.timing(latitude, {
        toValue: newLocation.latitude,
        duration: 2000,
        useNativeDriver: false,
      }),
      Animated.timing(longitude, {
        toValue: newLocation.longitude,
        duration: 2000,
        useNativeDriver: false,
      }),
    ]).start();
  }, [latitude, longitude]);

  useEffect(() => {
    return () => {
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
    };
  }, []);

  const clearRouteRetry = useCallback(() => {
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
  }, []);

  const resetRouteRetry = useCallback(() => {
    clearRouteRetry();
    retryCountRef.current = 0;
    setRetryCount(0);
  }, [clearRouteRetry]);

  const scheduleRouteRetry = useCallback(() => {
    if (retryCountRef.current >= MAX_ROUTE_RETRIES) {
      return;
    }

    if (retryTimeoutRef.current) {
      return;
    }

    const nextAttempt = retryCountRef.current + 1;
    retryTimeoutRef.current = setTimeout(() => {
      retryTimeoutRef.current = null;
      retryCountRef.current = nextAttempt;
      setRetryCount(nextAttempt);
    }, RETRY_BASE_DELAY_MS * nextAttempt);
  }, []);

  const handleRouteReady = useCallback(
    (result: {
      distance?: number;
      duration?: number;
      coordinates?: LatLng[];
    }) => {
      if (result?.distance) {
        setDistance(result.distance);
        setDuration(result.duration ?? null);
      }

      if (result.coordinates?.length) {
        fitMapToCoordinates(result.coordinates);
      }

      resetRouteRetry();
    },
    [fitMapToCoordinates, resetRouteRetry, setDistance, setDuration],
  );

  const handleRouteError = useCallback(
    (label: string) => (error: unknown) => {
      if (__DEV__) {
        console.log(`${label} route error:`, error);
      }

      if (String(error).includes("NOT_FOUND")) {
        scheduleRouteRetry();
        return;
      }

      clearRouteRetry();
    },
    [scheduleRouteRetry, clearRouteRetry],
  );

  // Stable per-leg error handlers so MapViewDirections doesn't see a new
  // onError prop on every render.
  const handleStoreRouteError = useMemo(
    () => handleRouteError("Detailed"),
    [handleRouteError],
  );
  const handleDeliveryRouteError = useMemo(
    () => handleRouteError("Delivery"),
    [handleRouteError],
  );
  const handleDefaultRouteError = useMemo(
    () => handleRouteError("Default"),
    [handleRouteError],
  );

  const openMaps = () => {
    try {
      // Validate all required coordinates to prevent app crashes
      // when trying to construct navigation URLs with invalid data
      if (!isValidCoordinate(locationPin?.location)) {
        console.log("Invalid rider location for maps navigation");
        Alert.alert(t("Navigation Error"), t("Rider location is unavailable."));
        return;
      }

      if (!isValidCoordinate(restaurantAddressPin?.location)) {
        console.log("Invalid store location for maps navigation");
        Alert.alert(
          t("Navigation Error"),
          t("Restaurant location is unavailable."),
        );
        return;
      }

      if (!isValidCoordinate(deliveryAddressPin?.location)) {
        console.log("Invalid customer location for maps navigation");
        Alert.alert(
          t("Navigation Error"),
          t("Delivery location is unavailable."),
        );
        return;
      }

      const rider = `${locationPin.location.latitude},${locationPin.location.longitude}`;
      const store = `${restaurantAddressPin.location.latitude},${restaurantAddressPin.location.longitude}`;
      const customer = `${deliveryAddressPin.location.latitude},${deliveryAddressPin.location.longitude}`;

      if (Platform.OS === "ios") {
        // Apple Maps (Only Rider -> Store -> Customer)
        const appleMapsUrl = `maps://app?saddr=${rider}&daddr=${order?.orderStatus === "PICKED" ? customer : store}`;
        // Added error handling for Linking
        Linking.openURL(appleMapsUrl).catch(() => {
          Alert.alert(
            t("Navigation Error"),
            t("Could not open maps application"),
          );
        });
      } else {
        // Google Maps (Supports waypoints: Rider -> Store -> Customer)
        const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${rider}&destination=${customer}&waypoints=${store}`;
        // Added error handling for Linking
        Linking.openURL(googleMapsUrl).catch(() => {
          Alert.alert(
            t("Navigation Error"),
            t("Could not open maps application"),
          );
        });
      }
    } catch (error) {
      // Added global error handling
      console.log("Error opening maps:", error);
      Alert.alert(
        t("Navigation Error"),
        t("An error occurred when trying to open maps"),
      );
    }
  };

  // Use Effect
  useEffect(() => {
    // Added validation for Google Maps API key to catch common configuration issues
    if (__DEV__ && (!GOOGLE_MAPS_KEY || GOOGLE_MAPS_KEY === "")) {
      console.log("Google Maps API key is missing or invalid");
    }
  }, [GOOGLE_MAPS_KEY]);

  // Move the marker only when the rider's coordinates actually change,
  // instead of re-animating on a timer to often-identical positions
  useEffect(() => {
    if (!locationPin?.location || !isValidCoordinate(locationPin.location)) {
      console.warn("Location pin is invalid or missing:", locationPin);
      return;
    }

    const next = {
      latitude: locationPin.location.latitude,
      longitude: locationPin.location.longitude,
    };
    const prev = lastMarkerLocation.current;

    if (!prev) {
      // Initial positioning (without animation)
      latitude.setValue(next.latitude);
      longitude.setValue(next.longitude);
    } else if (
      prev.latitude !== next.latitude ||
      prev.longitude !== next.longitude
    ) {
      moveMarker(next);
    }

    lastMarkerLocation.current = next;
  }, [latitude, locationPin, longitude, moveMarker]);

  useEffect(() => {
    return () => {
      latitude.stopAnimation();
      longitude.stopAnimation();
    };
  }, [latitude, longitude]);

  useEffect(() => {
    fitMapToCoordinates(activeRouteCoordinates);
  }, [activeRouteCoordinates, fitMapToCoordinates]);

  if (!order) return;

  const trackerStep =
    order?.orderStatus === "DELIVERED"
      ? 3
      : order?.orderStatus === "PICKED"
        ? 1
        : 0;
  const hasValidRiderLocation = isValidCoordinate(locationPin?.location);
  const hasValidRestaurantLocation = isValidCoordinate(
    restaurantAddressPin?.location,
  );
  const hasValidDeliveryLocation = isValidCoordinate(
    deliveryAddressPin?.location,
  );
  const canRenderMap =
    hasValidRiderLocation ||
    hasValidRestaurantLocation ||
    hasValidDeliveryLocation;

  return (
    <>
      <GestureHandlerRootView
        className="flex-1"
        style={{ backgroundColor: appTheme.themeBackground, height: "100%" }}
      >
        <View
          style={{
            height: height * 0.5,
            backgroundColor: "transparent",
          }}
        >
          {/* <Button title="Open in Maps" onPress={openMaps} /> */}
          <View style={{ position: "absolute", top: 16, end: 12, zIndex: 1 }}>
            <IconButton
              icon="pin"
              label={t("Open in Maps")}
              variant="glass"
              onPress={openMaps}
            />
          </View>
          {!GOOGLE_MAPS_KEY ? (
            <View className="flex-1 justify-center items-center">
              <SpinnerComponent size="large" />
            </View>
          ) : canRenderMap ? (
            <MapView
              ref={mapRef}
              style={{
                width: "100%",
                height: "100%",
                backgroundColor: appTheme.themeBackground,
              }}
              customMapStyle={customMapStyles}
              showsUserLocation
              showsCompass
              showsMyLocationButton
              zoomEnabled={true}
              zoomControlEnabled={true}
              rotateEnabled={false}
              mapPadding={{ top: 64, right: 16, bottom: 96, left: 16 }}
              onMapReady={() =>
                fitMapToCoordinates(activeRouteCoordinates, false)
              }
              initialRegion={{
                latitude:
                  (hasValidRiderLocation && locationPin?.location?.latitude) ||
                  (hasValidRestaurantLocation &&
                    restaurantAddressPin?.location?.latitude) ||
                  deliveryAddressPin?.location?.latitude ||
                  0.0,
                longitude:
                  (hasValidRiderLocation && locationPin?.location?.longitude) ||
                  (hasValidRestaurantLocation &&
                    restaurantAddressPin?.location?.longitude) ||
                  deliveryAddressPin?.location?.longitude ||
                  0.0,
                latitudeDelta: 0.0922,
                longitudeDelta: 0.0421,
              }}
              provider={PROVIDER_DEFAULT}
            // customMapStyle={MapStyles}
            >
              {deliveryAddressPin?.location && (
                <Marker
                  coordinate={deliveryAddressPin.location}
                  title={t("Delivery Address")}
                  onPress={() => {
                    linkToMapsApp(
                      deliveryAddressPin.location,
                      deliveryAddressPin.label,
                    );
                  }}
                >
                  <MapPin icon="home" tone="blue" />
                </Marker>
              )}
              {restaurantAddressPin?.location && (
                <Marker
                  coordinate={restaurantAddressPin.location}
                  title={t("Restaurant")}
                  onPress={() => {
                    linkToMapsApp(
                      restaurantAddressPin.location,
                      restaurantAddressPin.label,
                    );
                  }}
                >
                  <MapPin icon="bowl" tone="raised" />
                </Marker>
              )}
              {/* Added multiple validation checks for rider marker to prevent array index errors */}
              {locationPin?.location &&
                isValidCoordinate(locationPin.location) && (
                  <Marker.Animated
                    coordinate={{ latitude, longitude }}
                    title="Rider"
                    description={t("This is rider's location")}
                    onPress={() => {
                      if (
                        locationPin?.location &&
                        isValidCoordinate(locationPin.location)
                      ) {
                        linkToMapsApp(locationPin.location, locationPin.label);
                      }
                    }}
                  >
                    <MapPin icon="scooter" tone="saffron" />
                  </Marker.Animated>
                )}

              {/* Added validation for rider to restaurant directions */}
              {order?.orderStatus === "ACCEPTED" ||
                order?.orderStatus === "ASSIGNED"
                ? isValidCoordinate(locationPin?.location) &&
                isValidCoordinate(restaurantAddressPin?.location) &&
                GOOGLE_MAPS_KEY && (
                  <MapViewDirections
                    key={`store-route-${retryCount}`}
                    origin={locationPin?.location}
                    destination={restaurantAddressPin?.location}
                    apikey={GOOGLE_MAPS_KEY}
                    strokeWidth={6}
                    strokeColor={appTheme.mapRoute}
                    precision="low"
                    resetOnChange={false} // Prevents unnecessary recalculations
                    onReady={handleRouteReady}
                    optimizeWaypoints={true}
                    onError={handleStoreRouteError}
                  />
                )
                : null}

              {/* Added validation for rider to customer directions */}
              {order?.orderStatus === "PICKED" &&
                isValidCoordinate(locationPin?.location) &&
                isValidCoordinate(deliveryAddressPin?.location) &&
                GOOGLE_MAPS_KEY && (
                  <MapViewDirections
                    key={`delivery-route-${retryCount}`}
                    origin={locationPin?.location}
                    destination={deliveryAddressPin?.location}
                    apikey={GOOGLE_MAPS_KEY}
                    strokeWidth={6}
                    strokeColor={appTheme.mapRoute}
                    precision="low"
                    resetOnChange={false}
                    optimizeWaypoints={true}
                    onReady={handleRouteReady}
                    onError={handleDeliveryRouteError}
                  />
                )}

              {/* Added validation for restaurant to customer directions */}
              {order?.orderStatus !== "ACCEPTED" &&
                order?.orderStatus !== "PICKED" &&
                order?.orderStatus !== "ASSIGNED" &&
                isValidCoordinate(restaurantAddressPin?.location) &&
                isValidCoordinate(deliveryAddressPin?.location) && (
                  <MapViewDirections
                    key={`default-route-${retryCount}`}
                    origin={restaurantAddressPin?.location}
                    destination={deliveryAddressPin?.location}
                    apikey={GOOGLE_MAPS_KEY ?? ""}
                    strokeWidth={6}
                    precision="low"
                    strokeColor={appTheme.mapRoute}
                    resetOnChange={false}
                    optimizeWaypoints={true}
                    onReady={handleRouteReady}
                    onError={handleDefaultRouteError}
                  />
                )}
              {/* <Button title="Open in Maps" onPress={openMaps} /> */}
            </MapView>
          ) : (
            <View className="flex-1 justify-center items-center gap-y-3">
              <DText variant="h2">{t("Map not loaded.")}</DText>
              <DText color="inkMuted">{t("Location data is unavailable.")}</DText>
            </View>
          )}
        </View>

        <BottomSheet
          ref={bottomSheetRef}
          index={0} // Initially, the sheet starts at 50% height (snap point 0)
          snapPoints={["50%"]} // Snap points: 50%
          backgroundStyle={map_styles.backgroundStyle} // Optional, to style the background
          animateOnMount={true} // Ensure that the initial animation is applied
          handleIndicatorStyle={{
            backgroundColor: "transparent",
          }}
          enableDynamicSizing
          enableOverDrag={false}
          maxDynamicContentSize={height * 0.8} // Set a maximum dynamic content size (optional)
        >
          <BottomSheetView
            className="flex-1 overflow-hidden"
            style={{
              backgroundColor: c.surfaceRaised,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
            }}
          >
            <SheetRibbon />
            <BottomSheetScrollView
              showsVerticalScrollIndicator={false}
              style={{ backgroundColor: c.surfaceRaised }}
              contentContainerStyle={{
                paddingHorizontal: 16,
                paddingTop: 20,
                paddingBottom: insets.bottom + 16,
                gap: 16,
              }}
            >
              <View className="flex-row items-center justify-between gap-3">
                <View style={{ flex: 1 }}>
                  <DText variant="h2" numberOfLines={2}>
                    {order?.restaurant?.name ?? "-"}
                  </DText>
                  <DText variant="caption" color="inkMuted" selectable>
                    {t("Order ID")}
                    {order?.orderId ?? "-"}
                  </DText>
                </View>
                <StatusPill label={t(order?.orderStatus ?? "")} tone="blue" />
              </View>

              {tab !== "new_orders" && (
                <OrderTracker
                  current={trackerStep}
                  steps={[
                    { label: t("Order assigned"), icon: "bag" },
                    { label: t("Order picked up"), icon: "bowl" },
                    { label: t("Delivered"), icon: "home" },
                  ]}
                />
              )}

              {/* Restaurant */}
              <View className="flex-row items-center gap-3">
                <View style={{ flex: 1 }}>
                  <DText variant="label" color="inkMuted">
                    {t("Pickup Address")}
                  </DText>
                  <DText variant="bodyStrong">
                    {order?.restaurant?.address ?? "-"}
                  </DText>
                </View>
                {isValidCoordinate(restaurantAddressPin?.location) && (
                  <IconButton
                    icon="pin"
                    label={t("Open in Maps")}
                    variant="blue"
                    onPress={() =>
                      linkToMapsApp(
                        restaurantAddressPin.location,
                        restaurantAddressPin.label,
                      )
                    }
                  />
                )}
              </View>

              {/* Customer */}
              <View className="flex-row items-center gap-3">
                <View style={{ flex: 1 }}>
                  <DText variant="label" color="inkMuted">
                    {t("Delivery Address")}
                  </DText>
                  <DText variant="bodyStrong">
                    {order?.deliveryAddress?.deliveryAddress ?? "-"}
                  </DText>
                  {!!order?.user?.name && (
                    <DText variant="caption" color="inkMuted">
                      {order.user.name}
                    </DText>
                  )}
                </View>
                {!!order?.user?.phone && (
                  <IconButton
                    icon="phone"
                    label={t("Contact Customer")}
                    variant="blue"
                    onPress={() => Linking.openURL(`tel:${order.user.phone}`)}
                  />
                )}
                {tab === "processing" && (
                  <IconButton
                    icon="chat"
                    label={t("Chat")}
                    variant="blue"
                    badge={
                      unreadChat?.count
                        ? unreadChat.count > 99
                          ? "99+"
                          : unreadChat.count
                        : undefined
                    }
                    onPress={() => {
                      if (order?._id) markChatRead(order._id);
                      router.push({
                        pathname: "/chat",
                        params: {
                          phoneNumber: order?.user?.phone,
                          orderId: order?.orderId,
                          id: order?._id,
                        },
                      });
                    }}
                  />
                )}
              </View>

              {/* Payment: cash to the courier */}
              <View
                className="flex-row items-center justify-between rounded-2xl p-3"
                style={{ backgroundColor: c.surfaceSunken }}
              >
                <View className="flex-row items-center gap-2" style={{ flex: 1 }}>
                  <Icon name="cash" size={20} color={c.inkMuted} />
                  <DText variant="caption" color="inkMuted">
                    {order?.paymentStatus === "PAID"
                      ? t("Paid")
                      : t("Collect cash")}
                  </DText>
                </View>
                <DText variant="price">
                  {formatPrice(Number(order?.orderAmount) || 0)}
                </DText>
              </View>

              <AccordionItem title={t("Order Details")}>
                <ItemDetails orderData={order} tab={tab} />
              </AccordionItem>

              {/* Main action: one primary button */}
              {tab === "processing" && canPickupOrderForMode(order, mode) && (
                <Button
                  label={t("Pick up")}
                  variant="primary"
                  size="lg"
                  block
                  loading={loadingOrderStatus}
                  disabled={loadingOrderStatus}
                  onPress={() =>
                    mutateOrderStatus({
                      variables: { id: order?._id, status: "PICKED" },
                    })
                  }
                />
              )}

              {tab == "processing" && canDeliverOrderForMode(order, mode) && (
                <Button
                  label={t("Delivered it")}
                  variant="primary"
                  size="lg"
                  block
                  loading={loadingOrderStatus}
                  disabled={loadingOrderStatus}
                  onPress={() => {
                    const isUnpaid = order?.paymentStatus !== "PAID";
                    const amountNote = isUnpaid
                      ? `\n\n${t("Confirm you have collected")} ${formatPrice(Number(order?.orderAmount) || 0)}.`
                      : "";
                    Alert.alert(
                      t("Mark as Delivered?"),
                      `${t("This completes the order and cannot be undone.")}${amountNote}`,
                      [
                        { text: t("Cancel"), style: "cancel" },
                        {
                          text: t("Mark as Delivered"),
                          onPress: async () => {
                            await mutateOrderStatus({
                              variables: {
                                id: order?._id,
                                status: "DELIVERED",
                              },
                              onCompleted: () => {
                                setOrderId(order?.orderId);
                              },
                            });
                          },
                        },
                      ],
                    );
                  }}
                />
              )}

              {tab === "new_orders" && isNewOrderForMode(order, mode) && (
                <Button
                  label={t("Assign me")}
                  variant="primary"
                  size="lg"
                  block
                  loading={loadingAssignOrder}
                  disabled={loadingAssignOrder}
                  onPress={() =>
                    mutateAssignOrder({
                      variables: { id: order?._id },
                      refetchQueries: [
                        {
                          query: riderOrdersQuery,
                          variables: { userId: userId },
                        },
                      ],
                    })
                  }
                />
              )}
            </BottomSheetScrollView>
          </BottomSheetView>
        </BottomSheet>
      </GestureHandlerRootView>
      {
        <WelldoneComponent
          orderId={orderId}
          setOrderId={setOrderId}
          status={order?.orderStatus === "DELIVERED" ? "Delivered" : ""}
        />
      }
    </>
  );
}
