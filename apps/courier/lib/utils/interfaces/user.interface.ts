/* eslint-disable @typescript-eslint/no-empty-object-type */
import { Dispatch, SetStateAction } from "react";
import { IGlobalProviderProps } from "./global.interface";
import {
  IRiderEarnings,
  IRiderEarningsArray,
} from "./rider-earnings.interface";
import { ApolloError, NetworkStatus } from "@apollo/client";
import { IOrder } from "./order.interface";
import type { RiderQuery } from "@/lib/gql/graphql";

export interface IUserContextProps {
  loadingProfile: boolean;
  errorProfile: ApolloError | undefined;
  dataProfile: IRiderProfile | null;
  userId: string | null;
  setUserId: Dispatch<SetStateAction<string>>;
  loadingAssigned: boolean;
  errorAssigned: ApolloError | undefined;
  assignedOrders: IOrder[] | null;
  refetchAssigned: () => void;
  loadMoreAssigned: () => Promise<void>;
  hasMoreAssigned: boolean;
  refetchProfile: () => Promise<unknown>;
  networkStatusAssigned: NetworkStatus;
  modalVisible: IRiderEarnings & { bool: boolean };
  setModalVisible: Dispatch<SetStateAction<IRiderEarnings & { bool: boolean }>>;
  riderOrderEarnings: IRiderEarningsArray[];
  setRiderOrderEarnings: Dispatch<SetStateAction<IRiderEarningsArray[]>>;
}
// Stable callbacks and setters; kept apart so components that only act do not re-render on data changes.
export type IUserActions = Pick<
  IUserContextProps,
  "setUserId" | "refetchAssigned" | "loadMoreAssigned" | "refetchProfile" | "setModalVisible" | "setRiderOrderEarnings"
>;
export type IUserValue = Omit<IUserContextProps, keyof IUserActions>;
export interface IUserProviderProps extends IGlobalProviderProps {}

interface Zone {
  __typename: string;
  _id: string;
}

export interface WorkSchedule {
  day: string;
  enabled: boolean;
  slots: TimeSlot[];
  __typename: string;
}

export interface TimeSlot {
  startTime: string;
  endTime: string;
  __typename: string;
}

// Generated from the query: RIDER_PROFILE (rider.query.ts).
export type IRiderProfile = NonNullable<RiderQuery["rider"]>;
export type IRiderProfileResponse = RiderQuery;

export interface Order {
  _id: string;
  orderId: string;
  createdAt: string;
  acceptedAt?: string;
  readyAt?: string | null;
  scheduledFor?: string | null;
  arrivedAt?: string | null;
  noAnswerAt?: string | null;
  pickedAt?: string;
  assignedAt?: string;
  isPickedUp: boolean;
  deliveredAt?: string;
  expectedTime?: string;
  deliveryCharges: number;
  restaurant: {
    _id: string;
    name: string;
    address: string;
    location: {
      coordinates: [number, number];
    };
  };
  deliveryAddress: {
    location: {
      coordinates: [number, number];
    };
    deliveryAddress: string;
    label?: string;
    details?: string;
  };
  items: {
    _id: string;
    title: string;
    food: string;
    description?: string;
    quantity: number;
    variation: {
      _id: string;
      title: string;
      price: number;
    };
    addons?: {
      _id: string;
      title: string;
      description?: string;
      quantityMinimum: number;
      quantityMaximum: number;
      options: {
        _id: string;
        title: string;
        price: number;
      }[];
    }[];
    isActive: boolean;
    createdAt: string;
  }[];
  user: {
    _id: string;
    name: string;
    phone: string;
  };
  paymentMethod: string;
  paidAmount: number;
  orderAmount: number;
  paymentStatus: string;
  orderStatus: string;
  orderState?: string;
  tipping: number;
  taxationAmount: number;
  reason?: string;
  isRiderRinged: boolean;
  preparationTime?: string;
  rider?: {
    _id: string;
    name: string;
    username: string;
  };
}

export interface IRidersOnCompletedResponsee {
  rider: IRiderProfile;
  assignedOrders: Order[];
}
