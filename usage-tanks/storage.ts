import { useSyncExternalStore } from "react";

import { clampPercent } from "./calculations";
import type { ManualQuotaOverride, ManualQuotaOverrideMap, TankProviderId } from "./types";

const OVERRIDES_STORAGE_KEY = "t3code:usage-tanks:manual-overrides:v1";
const SELECTED_STORAGE_KEY = "t3code:usage-tanks:selected-provider:v1";
const VALID_PROVIDERS: ReadonlySet<string> = new Set<TankProviderId>([
  "claude",
  "codex",
  "antigravity",
]);

type Listener = () => void;

const overrideListeners = new Set<Listener>();
const selectedListeners = new Set<Listener>();

let cachedOverridesRaw: string | null = null;
let cachedOverridesValue: ManualQuotaOverrideMap = {};
let cachedSelectedValue: TankProviderId = "claude";
let selectedInitialized = false;

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function parseOverride(raw: unknown): ManualQuotaOverride | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const remaining = record.remainingPercent;
  if (typeof remaining !== "number" || !Number.isFinite(remaining)) return null;
  const cycleKind = record.cycleKind === "monthly" ? "monthly" : "weekly";
  const resetsAt =
    typeof record.resetsAt === "string" && Number.isFinite(Date.parse(record.resetsAt))
      ? record.resetsAt
      : null;
  const shortRemaining =
    typeof record.shortWindowRemainingPercent === "number" &&
    Number.isFinite(record.shortWindowRemainingPercent)
      ? clampPercent(record.shortWindowRemainingPercent)
      : null;
  const shortResetsAt =
    typeof record.shortWindowResetsAt === "string" &&
    Number.isFinite(Date.parse(record.shortWindowResetsAt))
      ? record.shortWindowResetsAt
      : null;
  const updatedAt =
    typeof record.updatedAt === "string" ? record.updatedAt : new Date().toISOString();

  return {
    remainingPercent: clampPercent(remaining),
    cycleKind,
    resetsAt,
    ...(shortRemaining !== null ? { shortWindowRemainingPercent: shortRemaining } : {}),
    ...(shortResetsAt !== null ? { shortWindowResetsAt: shortResetsAt } : {}),
    updatedAt,
  };
}

export function readManualQuotaOverrides(): ManualQuotaOverrideMap {
  const storage = getStorage();
  if (!storage) return cachedOverridesValue;
  let raw: string | null = null;
  try {
    raw = storage.getItem(OVERRIDES_STORAGE_KEY);
  } catch {
    return cachedOverridesValue;
  }
  if (raw === cachedOverridesRaw) return cachedOverridesValue;
  cachedOverridesRaw = raw;
  if (!raw) {
    cachedOverridesValue = {};
    return cachedOverridesValue;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null) {
      cachedOverridesValue = {};
      return cachedOverridesValue;
    }
    const next: Partial<Record<TankProviderId, ManualQuotaOverride>> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!VALID_PROVIDERS.has(key)) continue;
      const entry = parseOverride(value);
      if (entry) next[key as TankProviderId] = entry;
    }
    cachedOverridesValue = next;
  } catch {
    cachedOverridesValue = {};
  }
  return cachedOverridesValue;
}

function writeManualQuotaOverrides(next: ManualQuotaOverrideMap): void {
  const serialized = JSON.stringify(next);
  cachedOverridesRaw = serialized;
  cachedOverridesValue = next;
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(OVERRIDES_STORAGE_KEY, serialized);
    } catch {
      // Keep in-memory state if storage is unavailable or full.
    }
  }
  for (const listener of overrideListeners) listener();
}

export function saveManualQuotaOverride(
  providerId: TankProviderId,
  override: Omit<ManualQuotaOverride, "updatedAt">,
): void {
  const current = readManualQuotaOverrides();
  const normalized = parseOverride({
    ...override,
    updatedAt: new Date().toISOString(),
  });
  if (!normalized) return;
  writeManualQuotaOverrides({
    ...current,
    [providerId]: normalized,
  });
}

export function clearManualQuotaOverride(providerId: TankProviderId): void {
  const current = readManualQuotaOverrides();
  if (!(providerId in current)) return;
  const { [providerId]: _removed, ...rest } = current;
  writeManualQuotaOverrides(rest);
}

export function readSelectedTankProvider(): TankProviderId {
  if (!selectedInitialized) {
    selectedInitialized = true;
    const storage = getStorage();
    if (storage) {
      try {
        const stored = storage.getItem(SELECTED_STORAGE_KEY);
        if (stored && VALID_PROVIDERS.has(stored)) {
          cachedSelectedValue = stored as TankProviderId;
        }
      } catch {
        // Ignore storage read failures.
      }
    }
  }
  return cachedSelectedValue;
}

export function setSelectedTankProvider(providerId: TankProviderId): void {
  if (cachedSelectedValue === providerId && selectedInitialized) return;
  selectedInitialized = true;
  cachedSelectedValue = providerId;
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(SELECTED_STORAGE_KEY, providerId);
    } catch {
      // Ignore storage write failures.
    }
  }
  for (const listener of selectedListeners) listener();
}

function subscribeOverrides(listener: Listener): () => void {
  overrideListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      overrideListeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === OVERRIDES_STORAGE_KEY || event.key === null) {
      cachedOverridesRaw = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    overrideListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function subscribeSelected(listener: Listener): () => void {
  selectedListeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      selectedListeners.delete(listener);
    };
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === SELECTED_STORAGE_KEY || event.key === null) {
      selectedInitialized = false;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    selectedListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useManualQuotaOverrides(): ManualQuotaOverrideMap {
  return useSyncExternalStore(
    subscribeOverrides,
    readManualQuotaOverrides,
    () => ({}) as ManualQuotaOverrideMap,
  );
}

export function useSelectedTankProvider(): readonly [
  TankProviderId,
  (providerId: TankProviderId) => void,
] {
  const selected = useSyncExternalStore(
    subscribeSelected,
    readSelectedTankProvider,
    () => "claude" as TankProviderId,
  );
  return [selected, setSelectedTankProvider] as const;
}

/** Test helper to reset module-level caches between unit tests. */
export function _resetTankStorageCacheForTests(): void {
  cachedOverridesRaw = null;
  cachedOverridesValue = {};
  cachedSelectedValue = "claude";
  selectedInitialized = false;
}
