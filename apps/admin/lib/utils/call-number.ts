import { callNumber as call } from "@dastras/core";

export const callNumber = (phone?: string | null) => call(phone, { noPhone: "common.noPhone", failed: "common.callFailed" });
