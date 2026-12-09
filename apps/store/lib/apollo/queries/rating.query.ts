import { gql, type TypedDocumentNode } from "@apollo/client";
import type * as G from "@/lib/gql/graphql";

export const STORE_COURIER_REVIEWS: TypedDocumentNode<G.StoreCourierReviewsQuery, G.StoreCourierReviewsQueryVariables> = gql`
  query StoreCourierReviews {
    storeCourierReviews {
      average
      count
      reviews {
        stars
        comment
        authorRole
        createdAt
      }
    }
  }
`;

export const MY_COMPLAINTS: TypedDocumentNode<G.MyComplaintsQuery, G.MyComplaintsQueryVariables> = gql`
  query MyComplaints($limit: Int, $offset: Int) {
    myComplaints(limit: $limit, offset: $offset) {
      _id
      orderId
      about
      category
      text
      status
      resolution
      createdAt
    }
  }
`;
