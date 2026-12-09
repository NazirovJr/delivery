import {
  addonProblems,
  addToCart,
  buildAddress,
  buildOrderInput,
  cartTotal,
  CartLine,
  formIssues,
  newIdempotencyKey,
  normalizePhone,
  OrderForm,
  chosenRun,
  payable,
  Quote,
  quoteIsFree,
  runsOnly,
  scheduleDays,
  scheduledAt,
  setQuantity,
  unitPrice,
} from "@/lib/utils/new-order";

const line = (over: Partial<Omit<CartLine, "key">> = {}): Omit<CartLine, "key"> => ({
  foodId: "1",
  foodTitle: "Plov",
  variationId: "10",
  variationTitle: "Big",
  price: 30,
  quantity: 1,
  note: "",
  addons: [],
  ...over,
});

const form = (over: Partial<OrderForm> = {}): OrderForm => ({
  phone: "+992921234567",
  name: "Ali",
  customerFound: false,
  restaurantId: "5",
  cart: addToCart([], line()),
  pickup: false,
  address: "Rudaki 1",
  pin: { latitude: 39.5, longitude: 67.6 },
  otherRecipient: false,
  recipientName: "",
  recipientPhone: "",
  ...over,
});

describe("normalizePhone", () => {
  it("accepts the common ways of writing a local number", () => {
    for (const raw of ["+992 92 123 45 67", "992921234567", "921234567", "0921234567", "92-123-45-67"]) {
      expect(normalizePhone(raw)).toBe("+992921234567");
    }
  });

  it("rejects incomplete or too long numbers", () => {
    expect(normalizePhone("+992")).toBeNull();
    expect(normalizePhone("92123")).toBeNull();
    expect(normalizePhone("+9929212345678")).toBeNull();
  });
});

describe("cart", () => {
  const opt = { _id: "7", title: "Cheese", price: 3 };

  it("prices a line with its options", () => {
    const l = addToCart([], line({ quantity: 2, addons: [{ _id: "1", title: "Extra", options: [opt] }] }))[0];
    expect(unitPrice(l)).toBe(33);
    expect(cartTotal([l])).toBe(66);
  });

  it("merges identical lines and keeps different ones apart", () => {
    let cart = addToCart([], line());
    cart = addToCart(cart, line({ quantity: 2 }));
    expect(cart).toHaveLength(1);
    expect(cart[0].quantity).toBe(3);
    cart = addToCart(cart, line({ note: "no onion" }));
    cart = addToCart(cart, line({ addons: [{ _id: "1", title: "Extra", options: [opt] }] }));
    expect(cart).toHaveLength(3);
  });

  it("changes quantity and removes at zero", () => {
    const cart = addToCart([], line());
    expect(setQuantity(cart, cart[0].key, 4)[0].quantity).toBe(4);
    expect(setQuantity(cart, cart[0].key, 0)).toEqual([]);
  });
});

describe("buildOrderInput", () => {
  it("maps lines to the server shape and drops empty add-on groups", () => {
    const cart = addToCart(
      [],
      line({
        quantity: 2,
        note: " no salt ",
        addons: [
          { _id: "1", title: "Extra", options: [{ _id: "7", title: "Cheese", price: 3 }] },
          { _id: "2", title: "Sauce", options: [] },
        ],
      }),
    );
    expect(buildOrderInput(cart)).toEqual([
      { food: "1", variation: "10", quantity: 2, addons: [{ _id: "1", options: ["7"] }], specialInstructions: "no salt" },
    ]);
  });
});

describe("addonProblems", () => {
  const groups = [
    { _id: "1", title: "Size", min: 1, max: 1 },
    { _id: "2", title: "Extra", min: 0, max: 2 },
  ];
  const o = (id: string) => ({ _id: id, title: id, price: 0 });

  it("flags a required group left empty", () => {
    expect(addonProblems(groups, [])).toEqual(["1"]);
  });

  it("flags too many options", () => {
    const picked = [
      { _id: "1", title: "Size", options: [o("a")] },
      { _id: "2", title: "Extra", options: [o("a"), o("b"), o("c")] },
    ];
    expect(addonProblems(groups, picked)).toEqual(["2"]);
  });

  it("passes a valid choice", () => {
    expect(addonProblems(groups, [{ _id: "1", title: "Size", options: [o("a")] }])).toEqual([]);
  });
});

describe("formIssues", () => {
  it("is empty for a complete delivery order", () => {
    expect(formIssues(form())).toEqual([]);
  });

  it("lists what is missing", () => {
    expect(formIssues(form({ phone: "92", name: " ", restaurantId: null, cart: [], address: "", pin: null }))).toEqual([
      "phone",
      "name",
      "restaurant",
      "cart",
      "address",
      "pin",
    ]);
  });

  it("does not ask the name of a known customer, nor an address for pickup", () => {
    expect(formIssues(form({ name: "", customerFound: true, pickup: true, address: "", pin: null }))).toEqual([]);
  });

  it("requires the recipient phone when another person receives", () => {
    expect(formIssues(form({ otherRecipient: true, recipientPhone: "12" }))).toEqual(["recipientPhone"]);
    expect(formIssues(form({ otherRecipient: true, recipientPhone: "921234567" }))).toEqual([]);
  });
});

describe("buildAddress", () => {
  const merchant = { latitude: 39.4, longitude: 67.5 };
  it("uses the picked point for delivery and the merchant's for pickup", () => {
    const f = form();
    expect(buildAddress(f, " near the bank ", merchant)).toEqual({ deliveryAddress: "Rudaki 1", details: "near the bank", latitude: 39.5, longitude: 67.6 });
    expect(buildAddress({ ...f, pickup: true }, "x", merchant)).toEqual({ deliveryAddress: "", details: "", ...merchant });
  });
});

describe("newIdempotencyKey", () => {
  it("fits the server's key format and differs between calls", () => {
    const a = newIdempotencyKey();
    expect(a).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    expect(newIdempotencyKey()).not.toBe(a);
  });
});

describe("scheduleDays", () => {
  const now = Date.parse("2026-12-09T10:00:00Z"); // 15:00 in Dushanbe
  const hours = [{ day: "WED", times: [{ startTime: ["09", "00"], endTime: ["18", "00"] }] }];

  it("starts 45 minutes ahead on a 15-minute grid and covers seven days", () => {
    const days = scheduleDays(now, null);
    expect(days).toHaveLength(7);
    expect(days[0].slots[0]).toBe(Date.parse("2026-12-09T10:45:00Z"));
    expect(days[0].slots.every((s) => s % 900_000 === 0)).toBe(true);
    expect(days[1].slots[0]).toBe(Date.parse("2026-12-09T19:00:00Z"));
    expect(days[6].slots.at(-1)).toBeLessThanOrEqual(now + 7 * 86_400_000);
  });

  it("keeps the slots inside opening hours and drops closed days", () => {
    const days = scheduleDays(now, hours);
    expect(days).toHaveLength(1);
    expect(days[0].slots[0]).toBe(Date.parse("2026-12-09T10:45:00Z"));
    expect(days[0].slots.at(-1)).toBe(Date.parse("2026-12-09T13:00:00Z")); // 18:00 local
  });

  it("does not filter a merchant without hours", () => {
    expect(scheduleDays(now, [{ day: "WED", times: [] }])).toHaveLength(7);
  });
});

describe("formIssues scheduled", () => {
  it("asks for a time when scheduled without a slot", () => {
    expect(formIssues(form({ scheduled: true, slot: null }))).toEqual(["time"]);
    expect(formIssues(form({ scheduled: true, slot: 1 }))).toEqual([]);
  });
});

describe("delivery quote", () => {
  const run1 = "2026-12-10T10:00:00+05:00";
  const run2 = "2026-12-10T15:00:00+05:00";
  const quote = (over: Partial<Quote> = {}): Quote => ({ available: true, fee: 15, baseFee: 15, freeFrom: 100, areaTitle: "Village", runTimes: [], nextRuns: [], ...over });
  const runQuote = quote({ runTimes: ["10:00", "15:00"], nextRuns: [run1, run2] });

  it("blocks an address out of the zone, but not pickup", () => {
    const q = quote({ available: false, fee: null, message: "far" });
    expect(formIssues(form(), q)).toEqual(["delivery"]);
    expect(formIssues(form({ pickup: true, address: "", pin: null }), q)).toEqual([]);
  });

  it("adds the quoted fee to the payable sum, nothing for pickup", () => {
    expect(payable({ pickup: false }, 80, quote())).toBe(95);
    expect(payable({ pickup: true }, 80, quote())).toBe(80);
    expect(payable({ pickup: false }, 80, null)).toBe(80);
  });

  it("recognizes free delivery paid by the service", () => {
    expect(quoteIsFree(quote({ fee: 0 }))).toBe(true);
    expect(quoteIsFree(quote({ fee: 0, baseFee: 0 }))).toBe(false);
    expect(quoteIsFree(quote())).toBe(false);
  });

  it("sends the first run by default and the picked one otherwise", () => {
    const first = Date.parse(run1);
    const second = Date.parse(run2);
    expect(runsOnly(form(), runQuote)).toBe(true);
    expect(scheduledAt(form(), runQuote)).toBe(first);
    expect(scheduledAt(form({ slot: second }), runQuote)).toBe(second);
    expect(scheduledAt(form({ slot: 5 }), runQuote)).toBe(first);
    expect(chosenRun([], null)).toBeNull();
  });

  it("falls back to the usual schedule without runs", () => {
    expect(scheduledAt(form(), quote())).toBeNull();
    expect(scheduledAt(form({ scheduled: true, slot: 7 }), quote())).toBe(7);
    expect(scheduledAt(form({ pickup: true }), runQuote)).toBeNull();
  });

  it("asks for a time when a run-only area has no runs soon", () => {
    expect(formIssues(form(), quote({ runTimes: ["10:00"], nextRuns: [] }))).toEqual(["time"]);
    expect(formIssues(form(), runQuote)).toEqual([]);
  });
});
