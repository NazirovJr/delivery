/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from "@apollo/client";
import { useContext, useEffect, useMemo } from "react";

import UserContext from "../context/global/user.context";
import { OFFICE_CHAT } from "@/lib/apollo/queries/chat.query";
import { SUBSCRIPTION_OFFICE_CHAT } from "@/lib/apollo/subscriptions";

// Appends a message unless it is already there (mutation result and subscription both deliver it).
export const addOfficeMessage = (prev: any, message: any) => {
  const list: any[] = prev?.riderOfficeChat ?? [];
  if (!message || list.some((m) => m._id === message._id)) return prev;
  return { riderOfficeChat: [...list, message] };
};

// Office thread of the courier: cached query plus live updates; `unread` counts office messages not yet read.
export const useOfficeChat = ({
  skip = false,
  live = true,
}: { skip?: boolean; live?: boolean } = {}) => {
  const { dataProfile } = useContext(UserContext);
  const riderId = dataProfile?._id;
  const off = skip || !riderId;

  const { data, subscribeToMore } = useQuery(OFFICE_CHAT, {
    skip: off,
    fetchPolicy: live ? "cache-and-network" : "cache-only",
  });

  useEffect(() => {
    if (off || !live) return;
    return subscribeToMore({
      document: SUBSCRIPTION_OFFICE_CHAT,
      variables: { riderId },
      updateQuery: (prev, { subscriptionData }) =>
        addOfficeMessage(prev, subscriptionData.data?.subscriptionOfficeChat),
    });
  }, [off, live, riderId, subscribeToMore]);

  const messages: any[] = useMemo(() => data?.riderOfficeChat ?? [], [data]);
  const unread = messages.filter((m) => m.fromOffice && !m.isRead).length;
  return { messages, unread };
};
