import { useQuery } from "@apollo/client";
import { useContext } from "react";

import { GET_CONFIGURATION } from "@/lib/api/graphql";
import { AuthContext } from "@/lib/context/global/auth.context";
import { useRiderMode } from "@/lib/context/global/rider-mode.context";
import { RIDER_SERVER_MODES } from "@/lib/mode/rider-mode";
import { IConfiguration } from "@/lib/utils/interfaces";

const EMPTY: IConfiguration = { _id: "", riderAppSentryUrl: "", currency: "", currencySymbol: "" };

// Empty values until the first answer, so callers never see undefined.
export const useConfiguration = (): IConfiguration => {
  const { isAuthReady, token } = useContext(AuthContext);
  const { mode } = useRiderMode();
  const { data } = useQuery<{ configuration: IConfiguration }>(GET_CONFIGURATION, {
    skip: !isAuthReady || (mode === RIDER_SERVER_MODES.SINGLE && !token),
    // The office can change its phone at any time; a cached copy must not win.
    fetchPolicy: "cache-and-network",
  });
  return data?.configuration ?? EMPTY;
};
