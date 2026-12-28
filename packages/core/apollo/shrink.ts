import type { NormalizedCacheObject, StoreObject } from "@apollo/client";

const MENU_FIELD = /^restaurant\((\{.*\})\)$/;
const ROOTS = ["ROOT_QUERY", "ROOT_MUTATION", "ROOT_SUBSCRIPTION", "__META"];

type Ref = { __ref: string };
const isRef = (value: unknown): value is Ref => !!value && typeof (value as Ref).__ref === "string";

// Drops what nothing points to any more.
const collect = (data: Record<string, unknown>) => {
  const seen = new Set<string>(ROOTS);
  const walk = (value: unknown) => {
    if (!value || typeof value !== "object") return;
    if (!isRef(value)) return Object.values(value).forEach(walk);
    if (seen.has(value.__ref)) return;
    seen.add(value.__ref);
    walk(data[value.__ref]);
  };
  const meta = data.__META as { extraRootIds?: string[] } | undefined;
  meta?.extraRootIds?.forEach((id) => walk({ __ref: id }));
  ROOTS.forEach((root) => walk(data[root]));
  return Object.fromEntries(Object.entries(data).filter(([key]) => seen.has(key)));
};

// For `persist.shrink`: copies of the cache that forget saved menus one by one, the least recently visited first.
// The merchant stays for the lists and orders that show it; only its dishes go.
export const withoutOldMenus = (visitedAt: (merchantId: string) => number) =>
  function* (cache: NormalizedCacheObject): Generator<NormalizedCacheObject> {
    let data: Record<string, any> = { ...cache };
    const menus = Object.keys(data.ROOT_QUERY ?? {})
      .flatMap((field) => {
        const args = MENU_FIELD.exec(field)?.[1];
        const id: string | undefined = args && JSON.parse(args).id;
        return id ? [{ field, at: visitedAt(id) }] : [];
      })
      .sort((a, b) => a.at - b.at);

    for (const { field } of menus) {
      const root: StoreObject = { ...data.ROOT_QUERY };
      const merchant = root[field];
      delete root[field];
      data = { ...data, ROOT_QUERY: root };
      if (isRef(merchant) && data[merchant.__ref]) {
        const { options, addons, ...rest } = data[merchant.__ref];
        data[merchant.__ref] = rest;
        for (const category of rest.categories ?? []) {
          if (!isRef(category) || !data[category.__ref]) continue;
          const { foods, ...kept } = data[category.__ref];
          data[category.__ref] = kept;
        }
      }
      data = collect(data);
      yield data as NormalizedCacheObject;
    }
  };
