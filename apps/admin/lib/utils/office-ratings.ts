export type ComplaintFilter = "open" | "closed";
export type RatingTarget = "RIDER" | "CUSTOMER" | "RESTAURANT";
export type RatingFilter = { target: RatingTarget | null; low: boolean };

export const LOW_STARS = 2;
export const COMPLAINT_CATEGORIES = ["RUDE", "LATE", "ITEMS", "MONEY", "NO_SHOW", "UNSAFE", "OTHER"] as const;

export const complaintVariables = (f: ComplaintFilter) => ({ status: f });

export const ratingVariables = (f: RatingFilter) => ({
  target: f.target ?? undefined,
  maxStars: f.low ? LOW_STARS : undefined,
});

// Party roles come as MERCHANT (complaint author) or RESTAURANT (subject); both are the merchant.
export const roleKey = (role?: string | null): "customer" | "rider" | "restaurant" | "platform" | null => {
  switch (role) {
    case "CUSTOMER": return "customer";
    case "RIDER": return "rider";
    case "MERCHANT":
    case "RESTAURANT": return "restaurant";
    case "PLATFORM": return "platform";
    default: return null;
  }
};

export const categoryKey = (category?: string | null): string =>
  (COMPLAINT_CATEGORIES as readonly string[]).includes(category ?? "") ? (category as string) : "OTHER";

export const starsText = (stars: number): string => {
  const n = Math.max(0, Math.min(5, Math.round(stars)));
  return "★".repeat(n) + "☆".repeat(5 - n);
};

// "★ 4.5 (12)"; null while nobody has graded.
export const ratingLabel = (r?: { average?: number | null; count: number } | null): string | null =>
  r && r.count > 0 && r.average != null ? `★ ${r.average.toFixed(1)} (${r.count})` : null;
