import AsyncStorage from "@react-native-async-storage/async-storage";
import { ApolloClient, InMemoryCache, NormalizedCacheObject } from "@apollo/client";
import { offsetLimitPagination } from "@apollo/client/utilities";
import { ApolloRuntime as CoreRuntime, createApolloClient } from "@dastras/core";
import { router } from "expo-router";
import { Platform } from "react-native";

import { RiderEnvironment } from "@/environment";
import PublicAccessTokenService, {
  RIDER_PUBLIC_ACCESS_USER_AGENT,
} from "@/lib/services/public-access-token.service";
import { createRiderTokens } from "@/lib/services/rider-tokens";
import { removeSecureItem } from "@/lib/services/secure-storage";
import { getAppLocale } from "@/lib/utils/methods/app-locale";
import { IRestaurantLocation } from "@/lib/utils/interfaces";
import { calculateDistance } from "@/lib/utils/methods/custom-functions";
import {
  isInvalidRiderSessionError,
  publishSessionInvalidation,
} from "@/lib/utils/session";

interface SetupApolloOptions {
  environment: RiderEnvironment;
  riderIdKey: string;
  tokenKey: string;
  refreshTokenKey: string;
}

export interface ApolloRuntime extends CoreRuntime {
  client: ApolloClient<NormalizedCacheObject>;
}

export function createCache() {
  return new InMemoryCache({
    typePolicies: {
      Query: {
        fields: {
          _id: {
            keyArgs: ["string"],
          },
          orders: offsetLimitPagination(),
        },
      },
      Category: {
        fields: {
          foods: {
            merge(_existing, incoming) {
              return incoming;
            },
          },
        },
      },
      Food: {
        fields: {
          variations: {
            merge(_existing, incoming) {
              return incoming;
            },
          },
        },
      },
      Item: {
        fields: {
          image: {
            read(existing = null) {
              return existing;
            },
          },
        },
      },
      RestaurantPreview: {
        fields: {
          distanceWithCurrentLocation: {
            read(_existing: IRestaurantLocation, { variables, readField }) {
              const restaurantLocation: IRestaurantLocation | undefined =
                readField("location");
              if (
                !restaurantLocation?.coordinates[0] ||
                !restaurantLocation?.coordinates[1]
              ) {
                return;
              }
              return calculateDistance(
                restaurantLocation.coordinates[0][0][0],
                restaurantLocation.coordinates[0][0][1],
                variables?.latitude,
                variables?.longitude,
              );
            },
          },
        },
      },
    },
  });
}

export default function setupApollo({
  environment,
  riderIdKey,
  tokenKey,
  refreshTokenKey,
}: SetupApolloOptions): ApolloRuntime {
  const { GRAPHQL_URL, PUBLIC_ACCESS_REQUIRED, WS_GRAPHQL_URL } = environment;

  const runtime: ApolloRuntime = createApolloClient({
    httpUri: GRAPHQL_URL,
    wsUri: WS_GRAPHQL_URL,
    tokens: createRiderTokens(tokenKey, refreshTokenKey),
    lockKey: tokenKey,
    getLanguage: () => getAppLocale("ru"),
    cache: createCache(),
    persist: { storage: AsyncStorage, key: `apollo-cache:courier:${tokenKey}` },
    isSessionError: (error, operation) => isInvalidRiderSessionError(error, operation.operationName),
    extraHeaders: async ({ operation }) => {
      const headers: Record<string, string> = { "user-agent": RIDER_PUBLIC_ACCESS_USER_AGENT };
      // Without an operation these are the session refresh and socket headers. Waiting for the public
      // token there deadlocks: its own request waits in the auth link for that very refresh.
      if (PUBLIC_ACCESS_REQUIRED && operation && !operation.getContext().headers?.["x-skip-public-auth"]) {
        let publicToken: string | null = null;
        try {
          publicToken = await PublicAccessTokenService.getToken(runtime.client);
        } catch {
          publicToken = null;
        }
        headers["bop-auth"] = publicToken ? `Bearer ${publicToken}` : "";
        headers.nonce = PublicAccessTokenService.getNonce() || "";
      }
      return headers;
    },
    onSessionExpired: () => {
      // Queries normally run inside AuthProvider, whose subscriber performs a full logout. The fallback
      // covers a request that fails before that provider has mounted.
      const subscriberCount = publishSessionInvalidation({ riderIdKey, tokenKey });
      if (subscriberCount === 0) {
        void removeSecureItem(riderIdKey);
        router.replace("/login");
      }
    },
  }) as ApolloRuntime;
  return runtime;
}
