// The schema keeps the loose nullability of the Enatega API (`[Food]`, `_id: ID`), but the office
// resolvers never return null list items or objects without an id. Queries are typed with that view.
export type Strict<T> = T extends (infer U)[]
  ? Strict<NonNullable<U>>[]
  : T extends object
    ? Omit<{ [K in keyof T]: Strict<T[K]> }, "_id"> & ("_id" extends keyof T ? { _id: string } : unknown)
    : T;
