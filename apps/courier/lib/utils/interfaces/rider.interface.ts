import { IRiderProfile } from './user.interface'

export interface IRiderEarningsResponse {
  earnings: {
    data: {
      grandTotalEarnings: {
        riderTotal: number
      }
      earnings: {
        riderEarnings: {
          deliveryFee: number
          tip: number
          totalEarnings: number
        }
      }
    }
  }
}

// Fields of the TransactionHistory query (nullable in the schema).
export interface IRiderTransaction {
  status?: string | null
  amountTransferred?: number | null
  createdAt?: string | null
}

export interface IRiderTransactionHistoryResponse {
  transactionHistory: {
    data: IRiderTransaction[] | null
  }
}

export interface IRiderByIdResponse {
  rider: IRiderProfile
}

export interface IRiderCurrentWithdrawRequestResponse {
  riderCurrentWithdrawRequest: {
    _id: string
    requestAmount: number
    status: string
    createdAt: string
  }
}

export interface IRiderCurrentWithdrawRequest {
  _id: string
  requestAmount: number
  status: string
  createdAt: string
}
