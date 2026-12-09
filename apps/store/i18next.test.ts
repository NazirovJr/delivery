import { getI18n } from "react-i18next";

import i18next, { i18nReady } from "./i18next";
import { ru } from "./languages/ru";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "ru" }],
}));

describe("i18next", () => {
  it("is registered synchronously with ru resources", async () => {
    expect(getI18n()).toBe(i18next);
    const key = Object.keys(ru)[0];
    expect(i18next.t(key)).toBe((ru as Record<string, string>)[key]);
    await i18nReady;
    expect(i18next.language).toBe("ru");
  });
});
