import { createBoundedQueue } from "../../../packages/core/net/queue";
import { distanceMeters, shouldSendFix, type LocationFix } from "../../../packages/core/net/location-throttle";

const fix = (over: Partial<LocationFix> = {}): LocationFix => ({
  latitude: "39.5",
  longitude: "67.6",
  recordedAt: 100_000,
  accuracy: 10,
  ...over,
});

// ~0.001 degree of latitude is about 111 m
const moved = (m: number) => String(39.5 + m / 111_195);

describe("shouldSendFix", () => {
  it("sends the first fix", () => {
    expect(shouldSendFix(null, fix())).toBe(true);
  });

  it("drops inaccurate or accuracy-less fixes", () => {
    expect(shouldSendFix(null, fix({ accuracy: 51 }))).toBe(false);
    expect(shouldSendFix(null, fix({ accuracy: null }))).toBe(false);
  });

  it("needs both 8 s and 20 m since the last sent fix", () => {
    const prev = fix();
    expect(shouldSendFix(prev, fix({ recordedAt: 105_000, latitude: moved(100) }))).toBe(false);
    expect(shouldSendFix(prev, fix({ recordedAt: 109_000, latitude: moved(5) }))).toBe(false);
    expect(shouldSendFix(prev, fix({ recordedAt: 109_000, latitude: moved(100) }))).toBe(true);
  });

  it("sends a close fix after the max silence, but not before", () => {
    const prev = fix();
    expect(shouldSendFix(prev, fix({ recordedAt: 129_000 }))).toBe(false);
    expect(shouldSendFix(prev, fix({ recordedAt: 130_000 }))).toBe(true);
    expect(shouldSendFix(prev, fix({ recordedAt: 130_000, accuracy: 80 }))).toBe(false);
  });

  it("takes coordinates as strings (foreground) or numbers (background)", () => {
    const prev = fix({ latitude: 39.5, longitude: 67.6 });
    expect(shouldSendFix(prev, fix({ recordedAt: 120_000, latitude: Number(moved(50)) }))).toBe(true);
    expect(distanceMeters({ latitude: "39.5", longitude: "67.6" }, { latitude: 39.5, longitude: 67.6 })).toBe(0);
  });
});

describe("with the bounded location queue", () => {
  it("keeps only the latest points while offline and sends them oldest first", async () => {
    const queue = createBoundedQueue<number>(3);
    [1, 2, 3, 4, 5].forEach((n) => queue.push(n));
    expect(queue.size()).toBe(3);
    const sent: number[] = [];
    await queue.flush(async (n) => void sent.push(n));
    expect(sent).toEqual([3, 4, 5]);
  });
});
