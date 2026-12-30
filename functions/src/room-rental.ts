export const ROOM_RENTAL_CAPACITIES = [5, 10, 25, 50, 100, 500, 1000] as const;

export function isSupportedRoomRentalCapacity(value: unknown): value is (typeof ROOM_RENTAL_CAPACITIES)[number] {
  return typeof value === "number" && ROOM_RENTAL_CAPACITIES.includes(value as (typeof ROOM_RENTAL_CAPACITIES)[number]);
}

export type RoomRentalPlan = {
  planId: string;
  name: string;
  durationDays: number;
  priceCoins: number;
  active: boolean;
};

/**
 * No commercial room-rental prices are preloaded. Super Owner must explicitly
 * configure and approve plans before any room can be rented or renewed.
 */
export const DEFAULT_ROOM_RENTAL_PLANS: RoomRentalPlan[] = [];

export function validateRoomRentalPlans(value: unknown): RoomRentalPlan[] {
  if (!Array.isArray(value) || value.length > 12) {
    throw new Error("INVALID_ROOM_RENTAL_PLANS");
  }
  const ids = new Set<string>();
  return value.map((raw) => {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("INVALID_ROOM_RENTAL_PLAN");
    }
    const plan = raw as Record<string, unknown>;
    if (typeof plan.planId !== "string" || !/^[a-z0-9][a-z0-9_-]{2,40}$/.test(plan.planId) ||
        ids.has(plan.planId)) throw new Error("INVALID_ROOM_RENTAL_PLAN_ID");
    ids.add(plan.planId);
    if (typeof plan.name !== "string" || plan.name.trim().length < 3 || plan.name.trim().length > 80 ||
        !Number.isSafeInteger(plan.durationDays) || (plan.durationDays as number) < 1 ||
        (plan.durationDays as number) > 3650 ||
        !Number.isSafeInteger(plan.priceCoins) || (plan.priceCoins as number) < 1 ||
        (plan.priceCoins as number) > 100000000 ||
        typeof plan.active !== "boolean") throw new Error("INVALID_ROOM_RENTAL_PLAN_FIELDS");
    return {
      planId: plan.planId,
      name: plan.name.trim(),
      durationDays: plan.durationDays as number,
      priceCoins: plan.priceCoins as number,
      active: plan.active,
    };
  });
}

export function roomRentalExpiry(nowMs: number, durationDays: number): number {
  if (!Number.isSafeInteger(nowMs) || nowMs < 0 ||
      !Number.isSafeInteger(durationDays) || durationDays < 1 || durationDays > 3650) {
    throw new Error("INVALID_ROOM_RENTAL_EXPIRY");
  }
  const expiryMs = nowMs + durationDays * 24 * 60 * 60 * 1000;
  if (!Number.isSafeInteger(expiryMs)) {
    throw new Error("INVALID_ROOM_RENTAL_EXPIRY");
  }
  return expiryMs;
}

export function calculateRoomRentalBalance(balance: unknown, priceCoins: number): number | null {
  if (typeof balance !== "number" || !Number.isSafeInteger(balance) || balance < 0 ||
      !Number.isSafeInteger(priceCoins) || priceCoins < 1 || balance < priceCoins) return null;
  return balance - priceCoins;
}

export const ROOM_RENTAL_CURRENCY = "BetaCoins" as const;

export type RoomRentalCatalog = {
  plans: RoomRentalPlan[];
  version: number;
  currency: typeof ROOM_RENTAL_CURRENCY;
};

/** Catalog version zero means no configured offers; persisted versions must be positive. */
export function readRoomRentalCatalogVersion(exists: boolean, data: unknown): number {
  if (!exists) return 0;
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("INVALID_ROOM_RENTAL_CATALOG_VERSION");
  const version = (data as Record<string, unknown>).version;
  if (typeof version !== "number" || !Number.isSafeInteger(version) || version < 1) {
    throw new Error("INVALID_ROOM_RENTAL_CATALOG_VERSION");
  }
  return version;
}

/** Parse prices and version from the same authoritative document snapshot. */
export function readRoomRentalCatalog(exists: boolean, data: unknown): RoomRentalCatalog {
  const version = readRoomRentalCatalogVersion(exists, data);
  return {
    version, currency: ROOM_RENTAL_CURRENCY,
    plans: exists ? validateRoomRentalPlans((data as Record<string, unknown>).plans) : [...DEFAULT_ROOM_RENTAL_PLANS],
  };
}

export function nextRoomRentalCatalogVersion(exists: boolean, data: unknown): number {
  const version = readRoomRentalCatalogVersion(exists, data) + 1;
  if (!Number.isSafeInteger(version)) throw new Error("ROOM_RENTAL_CATALOG_VERSION_OVERFLOW");
  return version;
}

export type RoomRentalQuoteIntent = {
  planId: string;
  priceCoins: number;
  durationDays: number;
  catalogVersion: number;
  currency: typeof ROOM_RENTAL_CURRENCY;
  capacity: (typeof ROOM_RENTAL_CAPACITIES)[number];
};
export type RoomRentalQuote = RoomRentalQuoteIntent & { planName: string };

/** Reject incomplete, guessed, malformed or old-client quote requests before debit. */
export function validateRoomRentalQuoteIntent(args: {
  planId: unknown; expectedPriceCoins: unknown; expectedDurationDays: unknown;
  expectedCatalogVersion: unknown; expectedCurrency: unknown; capacity: unknown;
}): RoomRentalQuoteIntent {
  if (typeof args.planId !== "string" || !/^[a-z0-9][a-z0-9_-]{2,40}$/.test(args.planId) ||
      typeof args.expectedPriceCoins !== "number" || !Number.isSafeInteger(args.expectedPriceCoins) ||
      args.expectedPriceCoins < 1 || args.expectedPriceCoins > 100000000 ||
      typeof args.expectedDurationDays !== "number" || !Number.isSafeInteger(args.expectedDurationDays) ||
      args.expectedDurationDays < 1 || args.expectedDurationDays > 3650 ||
      typeof args.expectedCatalogVersion !== "number" || !Number.isSafeInteger(args.expectedCatalogVersion) ||
      args.expectedCatalogVersion < 1 || args.expectedCurrency !== ROOM_RENTAL_CURRENCY ||
      !isSupportedRoomRentalCapacity(args.capacity)) throw new Error("INVALID_ROOM_RENTAL_QUOTE");
  return { planId: args.planId, priceCoins: args.expectedPriceCoins, durationDays: args.expectedDurationDays,
    catalogVersion: args.expectedCatalogVersion, currency: ROOM_RENTAL_CURRENCY, capacity: args.capacity };
}

/** Derive immutable terms from the current transaction's catalog, never from client price alone. */
export function selectRoomRentalQuote(catalog: RoomRentalCatalog, intent: RoomRentalQuoteIntent): RoomRentalQuote | null {
  const plan = catalog.plans.find(entry => entry.planId === intent.planId && entry.active);
  if (!plan || catalog.version !== intent.catalogVersion || catalog.currency !== intent.currency ||
      plan.priceCoins !== intent.priceCoins || plan.durationDays !== intent.durationDays) return null;
  return { planId: plan.planId, planName: plan.name, priceCoins: plan.priceCoins,
    durationDays: plan.durationDays, catalogVersion: catalog.version, currency: catalog.currency, capacity: intent.capacity };
}

/** No legacy receipt can be upgraded from guessed terms. Replay uses original exact snapshots only. */
export function readRoomRentalQuote(value: unknown): RoomRentalQuote | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const keys = ["planId", "planName", "priceCoins", "durationDays", "catalogVersion", "currency", "capacity"];
  if (Object.keys(data).length !== keys.length || keys.some(key => !Object.hasOwn(data, key)) ||
      typeof data.planName !== "string" || data.planName.trim() !== data.planName || data.planName.length < 3 || data.planName.length > 80) return null;
  try {
    const intent = validateRoomRentalQuoteIntent({ planId: data.planId,
      expectedPriceCoins: data.priceCoins, expectedDurationDays: data.durationDays,
      expectedCatalogVersion: data.catalogVersion, expectedCurrency: data.currency, capacity: data.capacity });
    return { ...intent, planName: data.planName };
  } catch { return null; }
}

export function matchesRoomRentalQuoteIntent(quote: RoomRentalQuote, intent: RoomRentalQuoteIntent): boolean {
  return quote.planId === intent.planId && quote.priceCoins === intent.priceCoins &&
    quote.durationDays === intent.durationDays && quote.catalogVersion === intent.catalogVersion &&
    quote.currency === intent.currency && quote.capacity === intent.capacity;
}

export function matchesRoomRentalQuoteSnapshot(value: unknown, quote: RoomRentalQuote): boolean {
  const parsed = readRoomRentalQuote(value);
  return !!parsed && matchesRoomRentalQuoteIntent(parsed, quote) && parsed.planName === quote.planName;
}
