import { describe, expect, it } from "vitest";
import { isSubscriptionsEnabled } from "./billingConfig.js";

describe("subscription feature gate", () => {
  it("stays disabled unless explicitly enabled", () => {
    expect(isSubscriptionsEnabled({})).toBe(false);
    expect(isSubscriptionsEnabled({ SUBSCRIPTIONS_ENABLED: "false" })).toBe(false);
  });

  it("accepts an explicit true setting", () => {
    expect(isSubscriptionsEnabled({ SUBSCRIPTIONS_ENABLED: "true" })).toBe(true);
    expect(isSubscriptionsEnabled({ SUBSCRIPTIONS_ENABLED: " TRUE " })).toBe(true);
  });
});
