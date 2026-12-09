// Which location fixes are worth sending. One rule for the foreground watcher and the background task,
// so both report to the server at the same pace.
export const LOCATION_MAX_ACCURACY_M = 50;
export const LOCATION_MIN_INTERVAL_MS = 8000;
export const LOCATION_MIN_DISTANCE_M = 20;
// Heartbeat: a standing rider still reports this often (clients treat ~90 s as stale).
export const LOCATION_MAX_SILENCE_MS = 30000;

export interface LocationFix {
  latitude: number | string;
  longitude: number | string;
  // ms since epoch (the fix's own timestamp)
  recordedAt: number;
  accuracy?: number | null;
}

export const distanceMeters = (
  from: Pick<LocationFix, "latitude" | "longitude">,
  to: Pick<LocationFix, "latitude" | "longitude">,
) => {
  const rad = (v: number | string) => (Number(v) * Math.PI) / 180;
  const dLat = rad(to.latitude) - rad(from.latitude);
  const dLng = rad(to.longitude) - rad(from.longitude);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(from.latitude)) * Math.cos(rad(to.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// False for an inaccurate fix, or one that is both too soon and too close to the last sent one;
// after LOCATION_MAX_SILENCE_MS any accurate fix goes out.
export function shouldSendFix(previous: LocationFix | null | undefined, next: LocationFix): boolean {
  if ((next.accuracy ?? Infinity) > LOCATION_MAX_ACCURACY_M) return false;
  if (!previous) return true;
  const elapsed = next.recordedAt - previous.recordedAt;
  if (elapsed >= LOCATION_MAX_SILENCE_MS) return true;
  return !(
    elapsed < LOCATION_MIN_INTERVAL_MS ||
    distanceMeters(previous, next) < LOCATION_MIN_DISTANCE_M
  );
}
