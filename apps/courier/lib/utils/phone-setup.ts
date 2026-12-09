export type PhoneBrand = "xiaomi" | "tecno" | "samsung" | "huawei" | "other";

const BRANDS: [PhoneBrand, RegExp][] = [
  ["xiaomi", /xiaomi|redmi|poco/],
  ["tecno", /tecno|infinix|itel|transsion/],
  ["samsung", /samsung/],
  ["huawei", /huawei|honor/],
];

export const SETUP_SEEN_KEY = "dastras-phone-setup-seen";

export function detectPhoneBrand(...names: (string | null | undefined)[]): PhoneBrand {
  const s = names.filter(Boolean).join(" ").toLowerCase();
  return BRANDS.find(([, re]) => re.test(s))?.[0] ?? "other";
}

// i18n keys of the battery and autostart hints for the brand
export function phoneSetupHints(brand: PhoneBrand): { battery: string; autostart: string } {
  return { battery: `Phone setup battery ${brand}`, autostart: `Phone setup autostart ${brand}` };
}
