import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

export const CREATE_WITHDRAW_REQUEST: TypedDocumentNode<G.Mutation, G.MutationVariables> = gql`
  mutation Mutation($requestAmount: Float!, $userId: String!) {
    createWithdrawRequest(requestAmount: $requestAmount, userId: $userId) {
      status
    }
  }
`;
