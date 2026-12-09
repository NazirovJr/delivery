import type { TypedDocumentNode } from "@apollo/client";
import gql from "graphql-tag";
import type * as G from "@/lib/gql/graphql";

export const GET_CONFIGURATION: TypedDocumentNode<G.ConfigurationQuery, G.ConfigurationQueryVariables> = gql`
  query Configuration {
    configuration {
      _id
      currency
      currencySymbol
      riderAppSentryUrl
      officePhone
      transferEnabled
      transferQr
      transferAccount
      transferRecipient
      transferNote
      errandMaxPurchase
    }
  }
`;
