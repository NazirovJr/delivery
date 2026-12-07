import { isExpiredJwt } from "@/lib/utils/jwt";

const b64url = (v: object) => Buffer.from(JSON.stringify(v), "utf8").toString("base64url");
const token = (payload: object) => `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url(payload)}.sig`;
const NOW = 1_800_000_000_000;

describe("isExpiredJwt", () => {
  it("treats a missing token as not expired", () => {
    expect(isExpiredJwt(null, NOW)).toBe(false);
  });

  it("detects expired and soon-to-expire tokens", () => {
    expect(isExpiredJwt(token({ exp: NOW / 1000 - 60 }), NOW)).toBe(true);
    expect(isExpiredJwt(token({ exp: NOW / 1000 + 5 }), NOW)).toBe(true);
    expect(isExpiredJwt(token({ exp: NOW / 1000 + 3600 }), NOW)).toBe(false);
  });

  it("accepts tokens without exp", () => {
    expect(isExpiredJwt(token({ sub: "1" }), NOW)).toBe(false);
  });

  it("decodes base64url payloads with non-ASCII names", () => {
    const payload = { name: "Нозим Ҷалолов ✓", exp: NOW / 1000 + 3600, data: "??>>~~" };
    const t = token(payload);
    expect(t.split(".")[1]).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(isExpiredJwt(t, NOW)).toBe(false);
    expect(isExpiredJwt(token({ ...payload, exp: NOW / 1000 - 1 }), NOW)).toBe(true);
  });

  it("does not report an undecodable token as expired", () => {
    expect(isExpiredJwt("garbage", NOW)).toBe(false);
    expect(isExpiredJwt("a.%%%.c", NOW)).toBe(false);
  });
});
