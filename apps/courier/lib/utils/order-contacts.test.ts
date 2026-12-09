import { getOrderContacts } from "./order-contacts";

const user = { _id: "u", name: "Ali", phone: "+992111" };

describe("getOrderContacts", () => {
  it("calls the customer when there is no recipient", () => {
    const c = getOrderContacts({ user, source: "APP" });
    expect(c.hasRecipient).toBe(false);
    expect(c.callPhone).toBe("+992111");
    expect(c.isOffice).toBe(false);
  });

  it("calls the recipient when the order is for someone else", () => {
    const c = getOrderContacts({ user, recipientName: "Zarina", recipientPhone: " +992222 ", source: "OFFICE" });
    expect(c.hasRecipient).toBe(true);
    expect(c.callPhone).toBe("+992222");
    expect(c.customerPhone).toBe("+992111");
    expect(c.isOffice).toBe(true);
  });

  it("falls back to the customer phone when the recipient has only a name", () => {
    const c = getOrderContacts({ user, recipientName: "Zarina", recipientPhone: null });
    expect(c.hasRecipient).toBe(true);
    expect(c.callPhone).toBe("+992111");
  });
});
