import { gql } from "@apollo/client";

// Kept in core so backend/tools/extract_enatega_ops.py picks them up for the contract.
export const REFRESH_TOKEN = gql`
  mutation RefreshToken($token: String!) {
    refreshToken(token: $token) {
      userId
      token
      tokenExpiration
      refreshToken
      refreshTokenExpiration
    }
  }
`;

export const REVOKE_REFRESH_TOKEN = gql`
  mutation RevokeRefreshToken($token: String!) {
    revokeRefreshToken(token: $token)
  }
`;
