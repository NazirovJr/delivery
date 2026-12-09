// A queue that keeps only the latest `max` items: when the device is offline for long, the oldest points
// are dropped, not the newest, and memory stays bounded.
export interface BoundedQueue<T> {
  push(item: T): void;
  size(): number;
  // Sends the queued items oldest first. Stops at the first failure and keeps that item and the rest.
  // Concurrent calls share one pass. Resolves to the number of items sent.
  flush(send: (item: T) => Promise<void>): Promise<number>;
}

export function createBoundedQueue<T>(max: number): BoundedQueue<T> {
  let items: T[] = [];
  let running: Promise<number> | null = null;

  return {
    push(item) {
      items.push(item);
      if (items.length > max) items = items.slice(items.length - max);
    },
    size: () => items.length,
    flush(send) {
      if (running) return running;
      running = (async () => {
        let sent = 0;
        try {
          while (items.length) {
            await send(items[0]);
            items.shift();
            sent += 1;
          }
        } catch {
          // Still offline: the remainder waits for the next reconnect.
        }
        return sent;
      })().finally(() => {
        running = null;
      });
      return running;
    },
  };
}
