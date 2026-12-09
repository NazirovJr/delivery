import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

export const UPDATE_AVAILABILITY: TypedDocumentNode<G.ToggleStoreMutation, G.ToggleStoreMutationVariables> = gql`
  mutation ToggleStore($restaurantId: String!) {
    toggleStoreAvailability(restaurantId: $restaurantId) {
      _id
      isAvailable
    }
  }
`;
export const UPDATE_BUSINESS_DETAILS: TypedDocumentNode<G.UpdateRestaurantBussinessDetailsMutation, G.UpdateRestaurantBussinessDetailsMutationVariables> = gql`
  mutation UpdateRestaurantBussinessDetails(
    $updateRestaurantBussinessDetailsId: String!
    $bussinessDetails: BussinessDetailsInput
  ) {
    updateRestaurantBussinessDetails(
      id: $updateRestaurantBussinessDetailsId
      bussinessDetails: $bussinessDetails
    ) {
      success
      message
      data {
        _id
      }
    }
  }
`;
