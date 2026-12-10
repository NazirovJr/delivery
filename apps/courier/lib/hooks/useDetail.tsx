/* eslint-disable @typescript-eslint/no-explicit-any */
import { useContext, useEffect, useMemo, useState } from "react";

import {
  ApolloCache,
  FetchResult,
  ServerError,
  ServerParseError,
  useMutation,
  useQuery,
} from "@apollo/client";
import { GraphQLFormattedError } from "graphql";
import { Alert } from "react-native";
import { useTranslation } from "react-i18next";
import { useRouter } from "expo-router";
import { parseTimestamp } from "@dastras/core";
import { GET_CONFIGURATION } from "../api/graphql/query/configuration";
import {
  ASSIGN_ORDER,
  RIDER_MARK_ORDER,
  RIDER_MARK_TRANSFER,
  RIDER_RELEASE_ORDER,
  RIDER_SET_PURCHASE,
  RIDER_UNMARK_TRANSFER,
  UPDATE_ORDER_STATUS_RIDER,
} from "../apollo/mutations/order.mutation";
import { RIDER_CASH } from "../apollo/queries/cash.query";
import { RIDER_EARNINGS_GRAPH } from "../apollo/queries/earnings.query";
import {
  RIDER_ORDERS,
  RIDER_PROFILE,
  SINGLE_VENDOR_RIDER_ORDERS,
} from "../apollo/queries/rider.query";
import UserContext from "../context/global/user.context";
import { useRiderMode } from "../context/global/rider-mode.context";
import { RIDER_SERVER_MODES } from "../mode/rider-mode";
import { FlashMessageComponent } from "../ui/useable-components";
import { IOrder } from "../utils/interfaces/order.interface";
import type {
  AssignOrderMutation,
  RiderMarkOrderMutation,
  RiderReleaseOrderMutation,
  UpdateOrderStatusRiderMutation,
} from "@/lib/gql/graphql";

// All order mutations share one onCompleted/update handler.
type DetailMutationData = AssignOrderMutation &
  UpdateOrderStatusRiderMutation &
  RiderMarkOrderMutation &
  RiderReleaseOrderMutation;

interface RiderOrdersCacheData {
  riderOrders: IOrder[];
}

const useDetails = (orderData: IOrder) => {
  // Hooks
  const { t } = useTranslation();
  const router = useRouter();
  const { mode } = useRiderMode();
  const riderOrdersQuery =
    mode === RIDER_SERVER_MODES.SINGLE
      ? SINGLE_VENDOR_RIDER_ORDERS
      : RIDER_ORDERS;
  const { assignedOrders, loadingAssigned, userId } = useContext(UserContext);
  const [order, setOrder] = useState<IOrder>(orderData);

  useEffect(() => {
    if (!loadingAssigned && orderData?._id) {
      setOrder(
        assignedOrders?.find((o) => o._id === orderData._id) ?? orderData,
      );
    }
  }, [assignedOrders, loadingAssigned, orderData]);

  // Derive the prep/now second-of-day values once per order instead of building
  // six `new Date()` objects on every render.
  const { preparationSeconds, currentSeconds } = useMemo(() => {
    const preparationDate = parseTimestamp(order?.preparationTime);
    const preparationTime = {
      hours: preparationDate?.getHours() ?? 0,
      minutes: preparationDate?.getMinutes() ?? 0,
      seconds: preparationDate?.getSeconds() ?? 0,
    };
    const currentTime = {
      hours: new Date().getHours(),
      minutes: new Date().getMinutes(),
      seconds: new Date().getSeconds(),
    };
    return {
      preparationSeconds:
        preparationTime.hours * 3600 +
        preparationTime.minutes * 60 +
        preparationTime.seconds,
      currentSeconds:
        currentTime.hours * 3600 +
        currentTime.minutes * 60 +
        currentTime.seconds,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?._id, order?.preparationTime]);

  // Order updates arrive through UserContext's SUBSCRIPTION_ASSIGNED_RIDER /
  // SUBSCRIPTION_ZONE_ORDERS (upserted into RIDER_ORDERS -> assignedOrders), which
  // this hook already reads via `order`. A per-order SUBSCRIPTION_ORDERS here was a
  // duplicate socket whose result was never consumed, so it's removed.

  const {
    data: dataConfig,
    loading: loadingConfig,
    error: errorConfig,
  } = useQuery(GET_CONFIGURATION);

  const [mutateAssignOrder, { loading: loadingAssignOrder }] = useMutation(
    ASSIGN_ORDER,
    {
      refetchQueries: [{ query: riderOrdersQuery }],
      onCompleted,
      onError,
      update,
    },
  );

  const [mutateOrderStatus, { loading: loadingOrderStatus }] = useMutation(
    UPDATE_ORDER_STATUS_RIDER,
    {
      onCompleted,
      onError,
      update,
      // RIDER_ORDERS is kept in sync by update() (below), so it's not refetched
      // here. Intermediate transitions (PICKED/ASSIGNED) don't change earnings or
      // wallet, so they trigger no network refetch — the rider needs bandwidth to
      // navigate at that moment. Only a "DELIVERED" transition affects earnings /
      // wallet balance, so refetch just those two queries then.
      refetchQueries: (mutationResult) =>
        mutationResult.data?.updateOrderStatusRider?.orderStatus === "DELIVERED"
          ? [
              { query: RIDER_PROFILE, variables: { id: userId } },
              { query: RIDER_EARNINGS_GRAPH, variables: { riderId: userId } },
            ]
          : [],
    },
  );

  const [mutateMarkOrder, { loading: loadingMarkOrder }] = useMutation(
    RIDER_MARK_ORDER,
    { onCompleted, onError, update },
  );

  const [mutateReleaseOrder, { loading: loadingReleaseOrder }] = useMutation(
    RIDER_RELEASE_ORDER,
    { onCompleted, onError, update },
  );

  // The order is normalized by _id, so the sheet updates itself; only the cash screen needs a refetch.
  const [mutateMarkTransfer, { loading: loadingMarkTransfer }] = useMutation(
    RIDER_MARK_TRANSFER,
    { onError, refetchQueries: [{ query: RIDER_CASH }] },
  );

  const [mutateUnmarkTransfer, { loading: loadingUnmarkTransfer }] = useMutation(
    RIDER_UNMARK_TRANSFER,
    { onError, refetchQueries: [{ query: RIDER_CASH }] },
  );

  const [mutateSetPurchase, { loading: loadingSetPurchase }] = useMutation(
    RIDER_SET_PURCHASE,
    { onError },
  );

  async function onCompleted(result: DetailMutationData) {
    if (result.updateOrderStatusRider) {
      FlashMessageComponent({
        message: `${t("Order marked as")} ${result.updateOrderStatusRider.orderStatus}`,
      });
    }
    if (result.riderReleaseOrder) {
      FlashMessageComponent({ message: t("Order returned to the office") });
      router.replace("/(tabs)/home/orders/processing");
    }
    if (result.assignOrder) {
      FlashMessageComponent({
        message: "Order assigned",
      });
      router.replace("/(tabs)/home/orders/processing");
    }
  }

  function onError({
    graphQLErrors,
    networkError,
  }: {
    graphQLErrors: ReadonlyArray<GraphQLFormattedError>;
    networkError: Error | ServerParseError | ServerError | null;
  }) {
    let message = t("Something went wrong");
    if (graphQLErrors?.length) {
      message = graphQLErrors.map((o) => o.message).join(", ");
    }
    if (networkError) {
      message = t(
        "Unable to connect. Please check your internet and try again.",
      );
    }

    // Make failures visible to the rider. Critical connectivity/server failures
    // get a blocking Alert; operational (GraphQL) errors get a flash message.
    if (networkError) {
      Alert.alert(t("Something went wrong"), message);
    } else {
      FlashMessageComponent({ message });
    }
  }

  async function update(cache: ApolloCache<any>, { data }: FetchResult<DetailMutationData>) {
    const assigned = data?.assignOrder;
    if (assigned) {
      const existingData = cache.readQuery<RiderOrdersCacheData>({
        query: riderOrdersQuery,
      });
      if (existingData) {
        const index = existingData.riderOrders.findIndex(
          (o: IOrder) => o._id === assigned._id,
        );
        if (index > -1) {
          // The mutation returns only id, name and username of the rider.
          existingData.riderOrders[index].rider = assigned.rider as IOrder["rider"];
          existingData.riderOrders[index].orderStatus =
            assigned.orderStatus ?? existingData.riderOrders[index].orderStatus;
          cache.writeQuery({
            query: riderOrdersQuery,
            data: { riderOrders: [...existingData.riderOrders] },
          });
        }
      }
    }
    const released = data?.riderReleaseOrder;
    if (released) {
      const existingData = cache.readQuery<RiderOrdersCacheData>({
        query: riderOrdersQuery,
      });
      if (existingData) {
        cache.writeQuery({
          query: riderOrdersQuery,
          data: {
            riderOrders: existingData.riderOrders.filter(
              (o: IOrder) => o._id !== released._id,
            ),
          },
        });
      }
    }
    const marked = data?.riderMarkOrder;
    if (marked) {
      const existingData = cache.readQuery<RiderOrdersCacheData>({
        query: riderOrdersQuery,
      });
      const index =
        existingData?.riderOrders.findIndex((o: IOrder) => o._id === marked._id) ?? -1;
      if (existingData && index > -1) {
        const next = [...existingData.riderOrders];
        next[index] = {
          ...next[index],
          arrivedAt: marked.arrivedAt,
          noAnswerAt: marked.noAnswerAt,
        };
        cache.writeQuery({ query: riderOrdersQuery, data: { riderOrders: next } });
      }
    }
    const updated = data?.updateOrderStatusRider;
    if (updated) {
      const existingData = cache.readQuery<RiderOrdersCacheData>({
        query: riderOrdersQuery,
      });
      if (existingData) {
        const index = existingData.riderOrders.findIndex(
          (o: IOrder) => o._id === updated._id,
        );
        if (index > -1) {
          existingData.riderOrders[index].orderStatus =
            updated.orderStatus ?? existingData.riderOrders[index].orderStatus;
          // Ratings open only on delivery; the delivered screen reads them from here.
          existingData.riderOrders[index].canRate =
            updated.canRate ?? existingData.riderOrders[index].canRate;
          cache.writeQuery({
            query: riderOrdersQuery,
            data: { riderOrders: [...existingData.riderOrders] },
          });
        }
      }
    }
  }
  return {
    order,
    dataConfig,
    currentSeconds,
    preparationSeconds,
    loadingConfig,
    errorConfig,
    mutateAssignOrder,
    mutateOrderStatus,
    mutateMarkOrder,
    mutateReleaseOrder,
    mutateMarkTransfer,
    mutateUnmarkTransfer,
    mutateSetPurchase,
    loadingSetPurchase,
    loadingMarkTransfer,
    loadingUnmarkTransfer,
    loadingMarkOrder,
    loadingReleaseOrder,
    loadingAssignOrder,
    loadingOrderStatus,
  };
};

export default useDetails;
