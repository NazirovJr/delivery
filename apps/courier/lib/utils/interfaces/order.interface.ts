import { ReactNode } from "react";
import { ORDER_TYPE } from "../types";
import { IGlobalComponentProps } from "./global.interface";
import { IRestaurantProfile } from "./resturant.interface";
import { IRiderProfile } from "./user.interface";

export type ErrandFields = Pick<
  IOrder,
  "amountToCollect" | "kind" | "errandDetails" | "pickupAddress" | "pickupLocation" | "errandBudget" | "purchaseAmount" | "payer"
>;

export interface IOrderComponentProps extends IGlobalComponentProps {
  tab: ORDER_TYPE;
  _id: IOrder['_id'];
  orderId: IOrder['orderId'];
  orderStatus: IOrder['orderStatus'];
  restaurant: IOrder['restaurant'];
  deliveryAddress: IOrder['deliveryAddress'];
  deliveryAreaTitle?: IOrder['deliveryAreaTitle'];
  instructions?: IOrder['instructions'];
  paymentMethod: IOrder['paymentMethod'];
  transferStatus?: IOrder['transferStatus'];
  orderAmount: IOrder['orderAmount'];
  errand?: ErrandFields;
  paymentStatus: IOrder['paymentStatus'];
  acceptedAt: IOrder['acceptedAt'];
  readyAt?: IOrder['readyAt'];
  scheduledFor?: IOrder['scheduledFor'];
  user: IOrder['user'];
  recipientName?: IOrder["recipientName"];
  recipientPhone?: IOrder["recipientPhone"];
  source?: IOrder["source"];
  eta?: IOrder['eta'];
}

export interface IOrder {
  _id: string;
  orderId: string;
  paymentMethod?: string;
  transferStatus?: string | null;
  items: Array<{
    _id?: string;
    variation: {
      price: number;
      title: string;
    };
    addons?: Array<{
      _id: string;
      options: Array<{
        _id: string;
        price: number;
        title: string;
      }>;
    }>;
    description: ReactNode;
    image: string;
    title: string;
    quantity: number;
  }>;
  user: {
    _id: string;
    name: string;
    phone: string;
  };
  paymentStatus: string;
  createdAt: string;
  acceptedAt: string;
  readyAt?: string | null;
  scheduledFor?: string | null;
  arrivedAt?: string | null;
  noAnswerAt?: string | null;
  pendingChange?: {
    _id?: string | null;
    text?: string | null;
    lineTitle?: string | null;
    amount?: number | null;
    askedBy?: string | null;
  } | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
  source?: string | null;
  instructions?: string;
  deliveryAreaTitle?: string | null;
  deliveryAddress: {
    deliveryAddress: string;
    details?: string;
    voiceUrl?: string | null;
    location: {
      coordinates: Array<number>;
    };
  };
  orderAmount: number;
  amountToCollect?: number | null;
  kind?: string | null;
  errandDetails?: string | null;
  pickupAddress?: string | null;
  pickupLocation?: { coordinates: Array<number> } | null;
  errandBudget?: number | null;
  purchaseAmount?: number | null;
  payer?: string | null;
  orderStatus: string;
  orderState?: string;
  preparationTime: string;
  completionTime: string;
  eta?: {
    phase?: string;
    source?: string;
    readyAt?: string;
    estimatedArrivalAt?: string;
    windowStartAt?: string;
    windowEndAt?: string;
    durationSeconds?: number;
    distanceMeters?: number;
    calculatedAt?: string;
    lastLocationAt?: string;
  };
  isPickedUp: boolean;
  isRiderRinged: boolean;
  rider: IRiderProfile;
  restaurant: IRestaurantProfile;
  canRate?: string[] | null;
  myRatings?: Array<{ target: string; stars: number; comment?: string | null }> | null;
  customerRating?: { average?: number | null; count: number } | null;
}
