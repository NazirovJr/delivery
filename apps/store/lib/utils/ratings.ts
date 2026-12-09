export type RateTarget = "RIDER" | "CUSTOMER" | "RESTAURANT";
export type ComplaintAbout = RateTarget | "PLATFORM";

export type RatingSummary = { average?: number | null; count: number } | null | undefined;
export type MyRating = { target: string; stars: number; comment?: string | null };

// What the store may grade and whom it may complain about (the courier only if the order had one).
export const STORE_RATE_TARGETS: RateTarget[] = ["RIDER", "CUSTOMER"];

export const COMPLAINT_CATEGORIES = ["RUDE", "LATE", "ITEMS", "MONEY", "NO_SHOW", "UNSAFE", "OTHER"] as const;
export type ComplaintCategory = (typeof COMPLAINT_CATEGORIES)[number];

export const COMPLAINT_MIN_LENGTH = 10;
export const COMPLAINT_MAX_LENGTH = 2000;
export const RATING_COMMENT_MAX_LENGTH = 500;

// Translation keys (English text is the key).
export const RATE_TARGET_TITLES: Record<RateTarget, string> = {
  RIDER: "Rate the courier",
  CUSTOMER: "Rate the customer",
  RESTAURANT: "Rate the restaurant",
};

export const ABOUT_LABELS: Record<ComplaintAbout, string> = {
  RIDER: "Courier",
  CUSTOMER: "Customer",
  RESTAURANT: "Restaurant",
  PLATFORM: "Service",
};

export const CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  RUDE: "Rude behavior",
  LATE: "Delay",
  ITEMS: "Problem with the items",
  MONEY: "Money issue",
  NO_SHOW: "No show",
  UNSAFE: "Unsafe",
  OTHER: "Other",
};

export const AUTHOR_ROLE_LABELS: Record<string, string> = {
  CUSTOMER: "Customer",
  RIDER: "Courier",
  MERCHANT: "Restaurant",
};

export const COMPLAINT_STATUS_LABELS: Record<string, string> = {
  open: "Open",
  inProgress: "In progress",
  closed: "Closed",
};

// Targets from Order.canRate that the app supports, in the app's order.
export function ratableTargets(
  canRate: readonly string[] | null | undefined,
  allowed: readonly RateTarget[] = STORE_RATE_TARGETS,
): RateTarget[] {
  const can = new Set(canRate ?? []);
  return allowed.filter((target) => can.has(target));
}

export function ratedBy(myRatings: readonly MyRating[] | null | undefined, target: string): MyRating | null {
  return myRatings?.find((r) => r.target === target) ?? null;
}

export function complaintTargets(hasRider: boolean): ComplaintAbout[] {
  return hasRider ? ["RIDER", "CUSTOMER", "PLATFORM"] : ["CUSTOMER", "PLATFORM"];
}

// "★ 4.6 · 12"; nothing while there are no grades.
export function formatRatingSummary(summary: RatingSummary): string | null {
  if (!summary || summary.count <= 0 || summary.average == null) return null;
  return `★ ${summary.average.toFixed(1)} · ${summary.count}`;
}

export function isComplaintTextValid(text: string): boolean {
  const len = text.trim().length;
  return len >= COMPLAINT_MIN_LENGTH && len <= COMPLAINT_MAX_LENGTH;
}

// An empty comment is sent as null.
export function buildRatingComment(text: string): string | null {
  return text.trim().slice(0, RATING_COMMENT_MAX_LENGTH) || null;
}
