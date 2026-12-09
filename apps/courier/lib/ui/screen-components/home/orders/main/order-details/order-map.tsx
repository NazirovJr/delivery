import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Animated, Dimensions, Linking, Platform, View } from "react-native";
import MapView, { LatLng, MapStyleElement, Marker, PROVIDER_DEFAULT } from "react-native-maps";
import MapViewDirections from "react-native-maps-directions";

import useOrderDetail from "@/lib/hooks/useOrderDetails";
import { Button, DText, IconButton, useDastras } from "@/lib/ui/dastras";
import { CustomMapStyles } from "@/lib/utils/constants/map";
import { errandLabel, getPickupPoint, isErrand } from "@/lib/utils/errand";
import { linkToMapsApp, orderLandmark } from "@/lib/utils/methods";
import { logger, mapsAvailable, mapsUrls } from "@dastras/core";

import { isValidCoordinate } from "./coordinates";
import { MapPin } from "./map-pin";

const { height } = Dimensions.get("window");
const MAX_ROUTE_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 500;
const MAP_EDGE_PADDING = { top: 72, right: 48, bottom: 112, left: 48 };

type Detail = ReturnType<typeof useOrderDetail>;
type OrderMapProps = Pick<
  Detail,
  "restaurantAddressPin" | "deliveryAddressPin" | "GOOGLE_MAPS_KEY" | "setDistance" | "setDuration" | "locationPin"
> & { order: NonNullable<Detail["order"]> };

// No Google Maps key in this build: addresses as text and a button to the navigator app.
function MapFallback({ order, toCustomer, destination }: { order: OrderMapProps["order"]; toCustomer: boolean; destination?: LatLng }) {
  const { t } = useTranslation();
  const landmark = orderLandmark(order?.deliveryAddress);
  const pickup = getPickupPoint(order);
  const navigate = () => {
    if (!destination) return;
    const { native, web } = mapsUrls(destination.latitude, destination.longitude, toCustomer ? t("Delivery Address") : t("Restaurant"));
    Linking.openURL(Platform.OS === "android" ? native : web).catch(() => Linking.openURL(web));
  };
  return (
    <View className="flex-1 justify-center gap-y-3 px-4">
      <View>
        <DText variant="label" color="inkMuted">{t("Pickup Address")}</DText>
        <DText variant="bodyStrong">{isErrand(order) ? (pickup.anywhere ? t("Buy anywhere convenient") : pickup.address || "-") : (order?.restaurant?.address ?? "-")}</DText>
      </View>
      <View>
        <DText variant="label" color="inkMuted">{t("Delivery Address")}</DText>
        <DText variant="bodyStrong">{order?.deliveryAddress?.deliveryAddress ?? "-"}</DText>
        {!!order?.deliveryAreaTitle && <DText variant="caption">{t("Delivery area")}: {order.deliveryAreaTitle}</DText>}
        {!!landmark && <DText variant="caption">{t("Landmark")}: {landmark}</DText>}
      </View>
      {!!destination && <Button label={t("Open in navigator")} variant="primary" size="lg" block onPress={navigate} />}
    </View>
  );
}

// The upper half of the screen: the map with the three pins and the route to the next stop.
export function OrderMap({
  restaurantAddressPin,
  deliveryAddressPin,
  GOOGLE_MAPS_KEY,
  setDistance,
  setDuration,
  locationPin,
  order,
}: OrderMapProps) {
  const mapRef = useRef<MapView>(null);
  const retryTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const { c, scheme } = useDastras();
  const { t } = useTranslation();

  const customMapStyles = useMemo<MapStyleElement[]>(
    () => CustomMapStyles(c),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheme],
  );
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
      logger.warn("Attempted to move marker to invalid location");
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
        logger.error(`${label} route error:`, error);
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
        logger.warn("Invalid rider location for maps navigation");
        Alert.alert(t("Navigation Error"), t("Rider location is unavailable."));
        return;
      }

      if (!isValidCoordinate(restaurantAddressPin?.location)) {
        logger.warn("Invalid store location for maps navigation");
        Alert.alert(
          t("Navigation Error"),
          t("Restaurant location is unavailable."),
        );
        return;
      }

      if (!isValidCoordinate(deliveryAddressPin?.location)) {
        logger.warn("Invalid customer location for maps navigation");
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
      logger.error("Error opening maps:", error);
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
      logger.warn("Google Maps API key is missing or invalid");
    }
  }, [GOOGLE_MAPS_KEY]);

  // Move the marker only when the rider's coordinates actually change,
  // instead of re-animating on a timer to often-identical positions
  useEffect(() => {
    if (!locationPin?.location || !isValidCoordinate(locationPin.location)) {
      logger.warn("Location pin is invalid or missing:");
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
          {!mapsAvailable() ? (
            <MapFallback order={order} toCustomer={["PICKED", "DELIVERED"].includes(order?.orderStatus ?? "")} destination={activeRouteCoordinates[1]} />
          ) : canRenderMap ? (
            <MapView
              ref={mapRef}
              style={{
                width: "100%",
                height: "100%",
                backgroundColor: c.surface,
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
                  title={order && isErrand(order) ? t(errandLabel(order) ?? "Restaurant") : t("Restaurant")}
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
                    strokeColor={c.blue}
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
                    strokeColor={c.blue}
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
                    strokeColor={c.blue}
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
  );
}
