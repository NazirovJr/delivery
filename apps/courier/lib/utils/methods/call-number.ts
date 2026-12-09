import { callNumber as call } from "@dastras/core";

export const callNumber = (phoneNumber: string) =>
  call(phoneNumber, { noPhone: "No phone number", failed: "Could not start the call" });
