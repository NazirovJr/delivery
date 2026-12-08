import type { StoreByIdQuery } from "@/lib/gql/graphql";

export interface IStoreEarningsResponse {
  earnings: {
    data: {
      grandTotalEarnings: {
        storeTotal: number;
      };
      earnings: {
        storeEarnings: {
          deliveryFee: number;
          tip: number;
          totalEarnings: number;
        };
      };
    };
  };
}

export interface IStoreTransaction {
  status: string;
  amountTransferred: number;
  createdAt: string;
}

export interface IStoreTransactionHistoryResponse {
  transactionHistory: {
    data: IStoreTransaction[];
  };
}

export type IStoreByIdResponse = StoreByIdQuery;

export interface IStoreCurrentWithdrawRequestResponse {
  storeCurrentWithdrawRequest: {
    _id: string;
    requestAmount: number;
    status: string;
    createdAt: string;
  };
}

export interface IStoreCurrentWithdrawRequest {
  _id: string;
  requestAmount: number;
  status: string;
  createdAt: string;
}
