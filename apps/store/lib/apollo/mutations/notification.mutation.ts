import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

export const SAVE_TOKEN: TypedDocumentNode<G.SaveRestaurantTokenMutation, G.SaveRestaurantTokenMutationVariables> = gql`
  mutation saveRestaurantToken($token: String, $isEnabled: Boolean) {
    saveRestaurantToken(token: $token, isEnabled: $isEnabled) {
      _id
      notificationToken
      enableNotification
    }
  }
`;
