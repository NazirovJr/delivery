import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

export const STORE_LOGIN: TypedDocumentNode<G.RestaurantLoginMutation, G.RestaurantLoginMutationVariables> = gql`
  mutation RestaurantLogin(
    $username: String!
    $password: String!
    $notificationToken: String
  ) {
    restaurantLogin(
      username: $username
      password: $password
      notificationToken: $notificationToken
    ) {
      token
      tokenExpiration
      refreshToken
      refreshTokenExpiration
      restaurantId
      role
    }
  }
`;
