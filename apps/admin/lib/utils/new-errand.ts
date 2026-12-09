// Pure helpers of the errand part of the «new order by phone» screen: «buy and bring» and a parcel.

import { normalizePhone, quoteRuns, runsOnly, scheduledAt, type Issue, type Point, type Quote } from "@/lib/utils/new-order";

export type ErrandKind = "SHOPPING" | "PARCEL";
export type OrderMode = "FOOD" | ErrandKind;
export type Payer = "SENDER" | "RECIPIENT";

export type ErrandForm = {
  phone: string;
  name: string;
  customerFound: boolean;
  kind: ErrandKind;
  details: string;
  pickupAddress: string;
  pickupPin: Point | null;
  budget: string;
  address: string;
  pin: Point | null;
  otherRecipient: boolean;
  recipientPhone: string;
  recipientName: string;
  payer: Payer | null;
  scheduled?: boolean;
  slot?: number | null;
};

export type ErrandIssue = Exclude<Issue, "restaurant" | "cart"> | "details" | "pickup" | "pickupPin" | "budget" | "payer";

export const DETAILS_MIN = 3;
export const DETAILS_MAX = 2000;

const NO_PICKUP = { pickup: false };

// «1 200», «1200,5» → 1200.5; null for an empty or invalid amount.
export const parseAmount = (raw: string): number | null => {
  const n = Number(raw.replace(/\s/g, "").replace(",", "."));
  return raw.trim() && Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
};

// A parcel always has a recipient; for shopping it is optional.
export const hasRecipient = (f: Pick<ErrandForm, "kind" | "otherRecipient">) => f.kind === "PARCEL" || f.otherRecipient;

// What is still missing before the errand can be placed.
export const errandIssues = (f: ErrandForm, quote?: Quote | null, maxPurchase?: number | null): ErrandIssue[] => {
  const issues: ErrandIssue[] = [];
  const parcel = f.kind === "PARCEL";
  if (!normalizePhone(f.phone)) issues.push("phone");
  if (!f.customerFound && !f.name.trim()) issues.push("name");
  const len = f.details.trim().length;
  if (len < DETAILS_MIN || len > DETAILS_MAX) issues.push("details");
  if (parcel) {
    if (!f.pickupAddress.trim()) issues.push("pickup");
    if (!f.pickupPin) issues.push("pickupPin");
  }
  if (f.budget.trim()) {
    const budget = parseAmount(f.budget);
    if (budget == null || (maxPurchase != null && budget > maxPurchase)) issues.push("budget");
  }
  if (!f.address.trim()) issues.push("address");
  if (!f.pin) issues.push("pin");
  if (hasRecipient(f) && !normalizePhone(f.recipientPhone)) issues.push("recipientPhone");
  if (parcel && !f.payer) issues.push("payer");
  if (quote && !quote.available) issues.push("delivery");
  if (runsOnly(NO_PICKUP, quote) ? !quoteRuns(NO_PICKUP, quote).length : f.scheduled && f.slot == null) issues.push("time");
  return issues;
};

// The OfficeErrandInput of the server; call it only when errandIssues is empty.
export const buildErrandInput = (f: ErrandForm, addressDetails: string, comment: string, quote?: Quote | null) => {
  const at = scheduledAt({ ...NO_PICKUP, scheduled: f.scheduled, slot: f.slot }, quote);
  const pickupAddress = f.pickupAddress.trim();
  return {
    phone: normalizePhone(f.phone)!,
    name: f.name.trim() || undefined,
    kind: f.kind,
    details: f.details.trim(),
    address: { deliveryAddress: f.address.trim(), details: addressDetails.trim(), latitude: f.pin!.latitude, longitude: f.pin!.longitude },
    pickup: pickupAddress || f.pickupPin ? { address: pickupAddress || undefined, latitude: f.pickupPin?.latitude, longitude: f.pickupPin?.longitude } : undefined,
    budget: parseAmount(f.budget) ?? undefined,
    recipient: hasRecipient(f) ? { name: f.recipientName.trim() || undefined, phone: normalizePhone(f.recipientPhone)! } : undefined,
    payer: f.kind === "PARCEL" ? f.payer! : undefined,
    instructions: comment.trim() || undefined,
    scheduledFor: at != null ? new Date(at).toISOString() : undefined,
  };
};
