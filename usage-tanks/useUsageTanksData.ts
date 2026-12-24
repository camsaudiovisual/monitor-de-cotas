import { useAtomValue } from "@effect/atom-react";
import type {
  EnvironmentId,
  ServerProviderUsageWindow,
  UsageProviderKind,
} from "@t3tools/contracts";
import { makeWindow } from "@t3tools/shared/usageFormat";
import {
  collectLimitAccounts,
  collectLimitPools,
  displayLimitWindows,
} from "@t3tools/shared/usageLimits";
import { limitsNotice } from "@t3tools/shared/usageLimitsCopy";

import { useNowMinute } from "../../hooks/useNowMinute";
import { environmentPresentations } from "../../state/presentation";
import { useUsage } from "../../state/usage";
import { buildTankSnapshot, liveReadingFromWindows } from "./calculations";
import { useManualQuotaOverrides } from "./storage";
import {
  TANK_PROVIDERS,
  type LiveQuotaReading,
  type TankProviderId,
  type TankSnapshot,
  type TodaySpendReading,
} from "./types";

const NO_HIDDEN_PROVIDERS: ReadonlySet<UsageProviderKind> = new Set();
const EMPTY_TODAY_SPEND: TodaySpendReading = {
  costUsd: 0,
  totalTokens: 0,
  sessions: 0,
  hasRecords: false,
};
const EMPTY_TODAY_SPEND_MAP: ReadonlyMap<UsageProviderKind, TodaySpendReading> = new Map();

function poolWindowToServerWindow(
  window: ReturnType<typeof displayLimitWindows>[number],
  nowMs: number,
): ServerProviderUsageWindow {
  const memberWindow = window.members[0]?.window;
  const resets = window.resets
    .map((entry) => entry.member.window.resetsAt)
    .filter((value): value is string => typeof value === "string")
    .toSorted((a, b) => Date.parse(a) - Date.parse(b));
  // One account's past reset must not mark the whole pool as awaiting a reading.
  const earliestReset =
    resets.find((value) => Date.parse(value) > nowMs) ?? resets[0] ?? memberWindow?.resetsAt;

  return {
    id: window.id,
    kind: window.kind,
    label: window.label,
    usedPercent: window.usedPercent,
    ...(earliestReset ? { resetsAt: earliestReset } : {}),
    ...(memberWindow?.windowDurationMins !== undefined
      ? { windowDurationMins: memberWindow.windowDurationMins }
      : {}),
  };
}

function useBuiltTanks(options: {
  readonly selectedEnvironmentIds: ReadonlySet<EnvironmentId> | null;
  readonly nowMs: number;
  readonly todaySpendByKind: ReadonlyMap<UsageProviderKind, TodaySpendReading>;
}): readonly TankSnapshot[] {
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const manualOverrides = useManualQuotaOverrides();
  const { selectedEnvironmentIds, nowMs, todaySpendByKind } = options;

  const filteredPresentations = new Map(
    [...presentations].filter(
      ([environmentId]) =>
        selectedEnvironmentIds === null || selectedEnvironmentIds.has(environmentId),
    ),
  );

  const accounts = collectLimitAccounts(filteredPresentations);
  const pools = collectLimitPools(accounts, nowMs);
  const poolByDriver = new Map(pools.map((pool) => [pool.driver, pool]));

  // Also inspect raw server providers for unavailable notices and plan labels.
  const noticeByProvider = new Map<TankProviderId, string>();
  const rawPlanByProvider = new Map<TankProviderId, string>();

  for (const presentation of filteredPresentations.values()) {
    const config = presentation.serverConfig;
    if (!config) continue;

    for (const provider of config.providers) {
      const matched = TANK_PROVIDERS.find((meta) => provider.driver === meta.driverKind);
      if (!matched) continue;
      if (provider.auth.label && !rawPlanByProvider.has(matched.id)) {
        rawPlanByProvider.set(matched.id, provider.auth.label);
      }
      if (provider.usageLimits) {
        const notice = limitsNotice(provider.usageLimits);
        if (notice && !noticeByProvider.has(matched.id)) {
          noticeByProvider.set(matched.id, notice);
        }
      }
    }
  }

  return TANK_PROVIDERS.map((provider): TankSnapshot => {
    let live: LiveQuotaReading | null = null;
    const pool = poolByDriver.get(provider.driverKind);
    if (pool) {
      const pooledWindows = displayLimitWindows(pool).map((window) =>
        poolWindowToServerWindow(window, nowMs),
      );
      const planLabel =
        pool.accounts.find((account) => account.plan)?.plan ??
        rawPlanByProvider.get(provider.id) ??
        null;
      live = liveReadingFromWindows(
        provider.id,
        pooledWindows,
        planLabel,
        noticeByProvider.get(provider.id) ?? null,
      );
    }

    const todaySpend = todaySpendByKind.get(provider.usageProviderKind) ?? EMPTY_TODAY_SPEND;

    return buildTankSnapshot({
      provider,
      live,
      readerNotice: noticeByProvider.get(provider.id) ?? null,
      manual: manualOverrides[provider.id] ?? null,
      todaySpend,
      nowMs,
    });
  });
}

/** Lightweight hook for the floating mini-card: live WebSocket limits only, no usage summary scan. */
export function useUsageTanksMiniData(): {
  readonly tanks: readonly TankSnapshot[];
  readonly nowMs: number;
} {
  const nowMinute = useNowMinute();
  const nowMs = Date.parse(`${nowMinute}:00Z`);
  const tanks = useBuiltTanks({
    selectedEnvironmentIds: null,
    nowMs,
    todaySpendByKind: EMPTY_TODAY_SPEND_MAP,
  });
  return { tanks, nowMs };
}

/** Full hook for the Strategy tab: live limits + auto-refreshing today token/cost totals. */
export function useUsageTanksStrategyData(options?: {
  readonly selectedEnvironmentIds?: ReadonlySet<EnvironmentId> | null;
  readonly nowMs?: number;
}): {
  readonly tanks: readonly TankSnapshot[];
  readonly nowMs: number;
} {
  const nowMinute = useNowMinute();
  const clockMs = Date.parse(`${nowMinute}:00Z`);
  const nowMs = Math.max(clockMs, options?.nowMs ?? 0);
  const selectedEnvironmentIds = options?.selectedEnvironmentIds ?? null;

  // Derived from nowMs so the day window rolls over automatically at local midnight.
  // Reads directly from T3 Code's shared usage query cache (no background polling timer).
  const todayWindow = makeWindow(1, new Date(nowMs), "day");
  const usage = useUsage(todayWindow, selectedEnvironmentIds, NO_HIDDEN_PROVIDERS);

  const todaySpendByKind = new Map<UsageProviderKind, TodaySpendReading>();
  for (const provider of usage.merged.providers) {
    todaySpendByKind.set(provider.provider, {
      costUsd: provider.costUsd,
      totalTokens: provider.totalTokens,
      sessions: provider.sessions,
      hasRecords: provider.sessions > 0 || provider.totalTokens > 0 || provider.costUsd > 0,
    });
  }

  const tanks = useBuiltTanks({
    selectedEnvironmentIds,
    nowMs,
    todaySpendByKind,
  });

  return { tanks, nowMs };
}
