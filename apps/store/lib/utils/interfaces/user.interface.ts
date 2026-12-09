import type { StoreProfileQuery } from "@/lib/gql/graphql";
import type { Strict } from "@/lib/gql/strict";
/* eslint-disable @typescript-eslint/no-empty-object-type */
import { ApolloError, NetworkStatus } from "@apollo/client";
import { LocationPermissionResponse } from "expo-location";
import { Dispatch, SetStateAction } from "react";
import { IGlobalProviderProps } from "./global.interface";
import { IOrder } from "./order.interface";
import {
  IStoreEarnings,
  IStoreEarningsArray,
} from "./rider-earnings.interface";

export interface IUserContextProps {
  loadingProfile?: boolean;
  errorProfile?: ApolloError | undefined;
  dataProfile?: IStoreProfile | null;
  userId?: string | null;
  loadingAssigned?: boolean;
  errorAssigned?: ApolloError | undefined;
  assignedOrders?: IOrder[] | null;
  refetchAssigned?: () => void;
  refetchProfile?: () => void;
  networkStatusAssigned?: NetworkStatus;
  requestForegroundPermissionsAsync?: () => Promise<LocationPermissionResponse>;
  modalVisible: IStoreEarnings & { bool: boolean };
  setModalVisible: Dispatch<SetStateAction<IStoreEarnings & { bool: boolean }>>;
  setStoreOrderEarnings: Dispatch<SetStateAction<IStoreEarningsArray[] | null>>;
  storeOrdersEarnings: IStoreEarningsArray[] | null;
}
export interface IUserProviderProps extends IGlobalProviderProps {}

// Generated from the STORE_PROFILE query (store.query.ts).
export type IStoreProfile = NonNullable<Strict<StoreProfileQuery>["restaurant"]>;

export type IStoreProfileResponse = Strict<StoreProfileQuery>;

export interface Order {
  _id: string;
  orderId: string;
  createdAt: string;
  acceptedAt?: string;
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

export interface IStoreOnCompletedResponsee {
  restaurant: IStoreProfile;
  assignedOrders: Order[];
}
