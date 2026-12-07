export type Capability = "dispatch" | "couriers" | "merchants" | "settings";

// Screens without a requirement are open to every signed-in user.
export const hasCapability = (granted: readonly string[] | null | undefined, need: Capability | null): boolean =>
  !need || !!granted?.includes(need);
