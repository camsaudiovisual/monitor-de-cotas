import { ProviderDriverKind, type UsageProviderKind } from "@t3tools/contracts";

export type TankProviderId = "claude" | "codex" | "antigravity";

export type TankCycleKind = "weekly" | "monthly" | "session";

export type TankStatus =
  | "money_on_table"
  | "needs_attention"
  | "balanced"
  | "quota_exhausted"
  | "unconfigured";

export type TankDataSource = "live" | "manual" | "none";

export interface TankProviderPalette {
  readonly fill: string;
  readonly meniscus: string;
  readonly deep: string;
}

export interface TankProviderMeta {
  readonly id: TankProviderId;
  readonly name: string;
  readonly subtitle: string;
  readonly driverKind: ProviderDriverKind;
  readonly usageProviderKind: UsageProviderKind;
  readonly defaultCycle: Exclude<TankCycleKind, "session">;
  readonly palette: TankProviderPalette;
}

export const TANK_PROVIDERS: readonly TankProviderMeta[] = [
  {
    id: "claude",
    name: "Claude Code",
    subtitle: "Anthropic",
    driverKind: ProviderDriverKind.make("claudeAgent"),
    usageProviderKind: "claude",
    defaultCycle: "weekly",
    palette: {
      fill: "#D97757",
      meniscus: "#E89A7E",
      deep: "#B3583B",
    },
  },
  {
    id: "codex",
    name: "Codex",
    subtitle: "OpenAI",
    driverKind: ProviderDriverKind.make("codex"),
    usageProviderKind: "codex",
    defaultCycle: "weekly",
    palette: {
      fill: "#4AA988",
      meniscus: "#74C9AA",
      deep: "#337B62",
    },
  },
  {
    id: "antigravity",
    name: "Gemini",
    subtitle: "Antigravity",
    driverKind: ProviderDriverKind.make("antigravity"),
    usageProviderKind: "antigravity",
    defaultCycle: "weekly",
    palette: {
      fill: "#5A94D6",
      meniscus: "#84B5EA",
      deep: "#3E6FA8",
    },
  },
] as const;

export const TANK_PROVIDER_BY_ID: Readonly<Record<TankProviderId, TankProviderMeta>> = {
  claude: TANK_PROVIDERS[0]!,
  codex: TANK_PROVIDERS[1]!,
  antigravity: TANK_PROVIDERS[2]!,
};

export interface ManualQuotaOverride {
  readonly remainingPercent: number;
  readonly cycleKind: Exclude<TankCycleKind, "session">;
  readonly resetsAt: string | null;
  readonly shortWindowRemainingPercent?: number | null;
  readonly shortWindowResetsAt?: string | null;
  readonly updatedAt: string;
}

export type ManualQuotaOverrideMap = Readonly<Partial<Record<TankProviderId, ManualQuotaOverride>>>;

export interface ShortWindowReading {
  readonly label: string;
  /** Null when the window already renewed and no newer reading arrived. */
  readonly remainingPercent: number | null;
  readonly resetsAt: string | null;
}

/** Weekly allowance of a single model, such as Claude's Opus-only limit. */
export interface ModelWindowReading {
  readonly label: string;
  readonly remainingPercent: number;
  readonly resetsAt: string | null;
}

export interface TodaySpendReading {
  readonly costUsd: number;
  readonly totalTokens: number;
  readonly sessions: number;
  readonly hasRecords: boolean;
}

export interface LiveQuotaReading {
  readonly remainingPercent: number;
  readonly cycleKind: TankCycleKind;
  readonly windowDurationMins: number | null;
  readonly resetsAt: string | null;
  readonly windowLabel: string | null;
  readonly planLabel: string | null;
  readonly shortWindow: ShortWindowReading | null;
  readonly modelWindows: readonly ModelWindowReading[];
  readonly notice: string | null;
}

export interface TankSnapshot {
  readonly provider: TankProviderMeta;
  readonly source: TankDataSource;
  readonly hasLiveReader: boolean;
  readonly remainingPercent: number | null;
  readonly cycleKind: TankCycleKind;
  readonly cycleExhausted: boolean;
  readonly cycleLabel: string;
  readonly dailyBaselinePercent: number;
  readonly expectedRemainingPercent: number | null;
  readonly deltaPercent: number | null;
  readonly recommendedDailyPacePercent: number | null;
  readonly resetsAt: string | null;
  readonly status: TankStatus;
  readonly statusLabel: string;
  readonly statusReason: string;
  readonly shortWindow: ShortWindowReading | null;
  readonly modelWindows: readonly ModelWindowReading[];
  readonly todaySpend: TodaySpendReading;
  readonly planLabel: string | null;
  readonly windowLabel: string | null;
  readonly readerNotice: string | null;
  readonly manualOverride: ManualQuotaOverride | null;
}
