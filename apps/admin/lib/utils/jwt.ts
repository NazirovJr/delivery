import { jwtDecode } from "jwt-decode";

// A token we cannot read is not proof of expiry: the server decides, a 401 clears the session.
export const isExpiredJwt = (token: string | null, now = Date.now()): boolean => {
  if (!token) return false;
  try {
    const { exp } = jwtDecode<{ exp?: unknown }>(token);
    return typeof exp === "number" && exp * 1000 <= now + 15000;
  } catch {
    return false;
  }
};
