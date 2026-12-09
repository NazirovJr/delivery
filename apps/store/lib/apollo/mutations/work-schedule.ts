import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

export const UPDATE_WORK_SCHEDULE: TypedDocumentNode<G.UpdateTimingsMutation, G.UpdateTimingsMutationVariables> = gql`
  mutation UpdateTimings(
    $updateTimingsId: String!
    $openingTimes: [TimingsInput]
  ) {
    updateTimings(id: $updateTimingsId, openingTimes: $openingTimes) {
      _id
    }
  }
`;
