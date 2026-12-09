import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

export const RIDER_LOGIN: TypedDocumentNode<G.RiderLoginMutation, G.RiderLoginMutationVariables> = gql`
  mutation RiderLogin(
    $username: String
    $password: String
    $notificationToken: String
    $timeZone: String!
  ) {
    riderLogin(
      username: $username
      password: $password
      notificationToken: $notificationToken
      timeZone: $timeZone
    ) {
      userId
      token
      refreshToken
      refreshTokenExpiration
    }
  }
`;
