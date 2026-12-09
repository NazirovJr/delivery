import { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { Tabs } from "expo-router";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useQuery } from "@apollo/client";

import { OFFICE_COMPLAINTS } from "@/lib/apollo/documents";
import { Capability, useAuth } from "@/lib/context/auth";
import { useRiders } from "@/lib/hooks/useOffice";
import { BottomNav, IconName } from "@/lib/ui/dastras";

// Tab → icon and the capability that shows it (null: always).
const TABS: Record<string, { icon: IconName; needs: Capability | null }> = {
  orders: { icon: "bag", needs: "dispatch" },
  couriers: { icon: "scooter", needs: "couriers" },
  chats: { icon: "chat", needs: "couriers" },
  merchants: { icon: "bowl", needs: "merchants" },
  complaints: { icon: "document", needs: "dispatch" },
  reviews: { icon: "star", needs: "dispatch" },
  settings: { icon: "sliders", needs: null },
};

const COMPLAINTS_POLL_MS = 60_000;
const badgeFor = (n: number) => (n ? (n > 99 ? "99+" : n) : undefined);

export default function TabsLayout() {
  const { t } = useTranslation();
  const { can } = useAuth();
  const insets = useSafeAreaInsets();
  const riders = useRiders("", false, !can("couriers"));
  const complaints = useQuery(OFFICE_COMPLAINTS, {
    variables: { status: "open", limit: 100 },
    skip: !can("dispatch"),
    pollInterval: COMPLAINTS_POLL_MS,
  });
  const openComplaints = complaints.data?.officeComplaints.length ?? 0;
  const unread = (riders.data?.officeRiders ?? []).reduce((n, r) => n + r.unread, 0);
  const visible = (name: string) => { const need = TABS[name].needs; return !need || can(need); };

  const bar = ({ state, descriptors, navigation }: BottomTabBarProps) => {
    const routes = state.routes.filter((r) => TABS[r.name] && visible(r.name));
    const active = routes.findIndex((r) => r.key === state.routes[state.index]?.key);
    return (
      <BottomNav
        active={active}
        bottomInset={insets.bottom}
        items={routes.map((r) => ({
          label: String(descriptors[r.key].options.title ?? r.name),
          icon: TABS[r.name].icon,
          badge: badgeFor(r.name === "chats" ? unread : r.name === "complaints" ? openComplaints : 0),
        }))}
        onChange={(i) => navigation.navigate(routes[i].name as never)}
      />
    );
  };

  return (
    <Tabs tabBar={bar} screenOptions={{ headerShown: false }}>
      {Object.keys(TABS).map((name) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{ title: t(`nav.${name}`), href: visible(name) ? undefined : null }}
        />
      ))}
    </Tabs>
  );
}
