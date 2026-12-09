import { detectPhoneBrand, phoneSetupHints } from "../lib/utils/phone-setup";

describe("detectPhoneBrand", () => {
  it.each([
    ["Xiaomi", "xiaomi"],
    ["Redmi", "xiaomi"],
    ["POCO", "xiaomi"],
    ["TECNO", "tecno"],
    ["Infinix", "tecno"],
    ["samsung", "samsung"],
    ["HUAWEI", "huawei"],
    ["HONOR", "huawei"],
    ["Google", "other"],
  ])("%s -> %s", (name, brand) => {
    expect(detectPhoneBrand(name)).toBe(brand);
  });

  it("falls back to the second name and to other", () => {
    expect(detectPhoneBrand(null, "Redmi")).toBe("xiaomi");
    expect(detectPhoneBrand(undefined, null)).toBe("other");
  });
});

describe("phoneSetupHints", () => {
  it("returns per-brand keys", () => {
    expect(phoneSetupHints("samsung")).toEqual({
      battery: "Phone setup battery samsung",
      autostart: "Phone setup autostart samsung",
    });
  });
});
