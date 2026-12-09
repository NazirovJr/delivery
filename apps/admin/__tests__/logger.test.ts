import { createSentrySink, describeError, logger, setLogSink } from "@dastras/core";

describe("logger", () => {
  const apolloLike = {
    message: "Network request failed",
    operation: { variables: { phone: "+992900000000" } },
    graphQLErrors: [{ extensions: { code: "UNAUTHENTICATED" } }],
    stack: "secret stack",
  };

  it("describes an error by message and code only", () => {
    expect(describeError(apolloLike)).toEqual({ message: "Network request failed", code: "UNAUTHENTICATED" });
    expect(describeError("boom")).toEqual({ message: "boom" });
    expect(describeError(undefined)).toEqual({ message: "" });
  });

  it("prints in dev without the variables", () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    logger.error("Order failed", apolloLike, { operation: "PlaceOrder" });
    const printed = JSON.stringify(spy.mock.calls);
    expect(printed).toContain("Order failed: Network request failed");
    expect(printed).toContain("PlaceOrder");
    expect(printed).not.toContain("+992900000000");
    expect(printed).not.toContain("secret stack");
    spy.mockRestore();
  });

  it("sends warn/error to Sentry in release, drops debug", () => {
    const g = globalThis as unknown as { __DEV__: boolean };
    const dev = g.__DEV__;
    g.__DEV__ = false;
    const captureMessage = jest.fn();
    setLogSink(createSentrySink({ captureMessage }));
    logger.debug("noise");
    logger.warn("careful");
    logger.error("Order failed", apolloLike, { operation: "PlaceOrder" });
    expect(captureMessage).toHaveBeenCalledTimes(2);
    expect(captureMessage).toHaveBeenLastCalledWith("Order failed: Network request failed", {
      level: "error",
      tags: { code: "UNAUTHENTICATED", operation: "PlaceOrder" },
    });
    setLogSink(undefined);
    g.__DEV__ = dev;
  });
});
