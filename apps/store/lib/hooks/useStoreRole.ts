import { useStoreMode } from "@/lib/context/global/store-mode.context";
import { useUserContext } from "@/lib/context/global/user.context";
import { getStoreId, setItem } from "@/lib/services";
import { parseRole, roleStorageKey, type StoreRole } from "@/lib/utils/methods/role-access";
import { useEffect, useState } from "react";

// The role from the profile; until it loads, the one saved at login.
export default function useStoreRole(): StoreRole {
  const { storeIdKey } = useStoreMode();
  const { dataProfile } = useUserContext();
  const [saved, setSaved] = useState<string | null>(null);
  const profileRole = dataProfile?.role;
  const key = roleStorageKey(storeIdKey);

  useEffect(() => {
    if (profileRole) {
      setSaved(profileRole);
      void setItem(key, profileRole);
    } else {
      void getStoreId(key).then(setSaved);
    }
  }, [key, profileRole]);

  return parseRole(profileRole ?? saved);
}
