import type { ServerProviderUsageWindow } from "@t3tools/contracts";
import { msg } from "gt-react";

import { m } from "../../i18n/messages";
import type {
  LiveQuotaReading,
  ManualQuotaOverride,
  ModelWindowReading,
  ShortWindowReading,
  TankCycleKind,
  TankProviderMeta,
  TankSnapshot,
  TankStatus,
  TodaySpendReading,
} from "./types";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export const WEEKLY_DAYS = 7;
export const MONTHLY_DAYS = 30;
export const LOW_TANK_THRESHOLD_PERCENT = 15;
export const SHORT_WINDOW_ATTENTION_PERCENT = 15;
export const BEHIND_PACE_ATTENTION_DELTA = -15;
export const SURPLUS_MONEY_ON_TABLE_DELTA = 10;

const CYCLE_MONTHLY_LABEL = msg("Ciclo mensal");
const CYCLE_SESSION_LABEL = msg("Janela curta");
const CYCLE_WEEKLY_LABEL = msg("Ciclo semanal");
const STATUS_UNCONFIGURED_LABEL = msg("Sem leitura");
const STATUS_UNCONFIGURED_REASON = msg(
  'Sem leitura automática disponível. Use "Ajustar leitura" para calibrar este tanque.',
);
const STATUS_AWAITING_LABEL = msg("Aguardando leitura");
const STATUS_AWAITING_REASON = msg(
  "O ciclo já renovou. O saldo aparece quando chegar uma nova leitura.",
);
const STATUS_ATTENTION_LABEL = msg("Pede atenção");
const STATUS_QUOTA_EXHAUSTED_WEEKLY_LABEL = msg("Cota semanal esgotada");
const STATUS_QUOTA_EXHAUSTED_MONTHLY_LABEL = msg("Cota mensal esgotada");
const STATUS_QUOTA_EXHAUSTED_SESSION_LABEL = msg("Janela curta esgotada");
const STATUS_EXHAUSTED_WEEKLY_WITH_SHORT_REASON = msg(
  "A cota semanal está esgotada (0% restantes). A janela curta ainda tem saldo, mas novos usos ficam bloqueados até a renovação.",
);
const STATUS_EXHAUSTED_MONTHLY_WITH_SHORT_REASON = msg(
  "A cota mensal está esgotada (0% restantes). A janela curta ainda tem saldo, mas novos usos ficam bloqueados até a renovação.",
);
const STATUS_EXHAUSTED_WEEKLY_REASON = msg(
  "A cota semanal está esgotada (0% restantes). Aguarde a renovação para voltar a usar.",
);
const STATUS_EXHAUSTED_MONTHLY_REASON = msg(
  "A cota mensal está esgotada (0% restantes). Aguarde a renovação para voltar a usar.",
);
const STATUS_EXHAUSTED_SESSION_REASON = msg(
  "A janela curta está esgotada (0% restantes). Aguarde a renovação para voltar a usar.",
);
const STATUS_MONEY_LABEL = msg("Dinheiro na mesa");
const STATUS_BALANCED_LABEL = msg("No ritmo");
const STATUS_BALANCED_PACE_REASON = msg(
  "Consumo alinhado com o ritmo proporcional do ciclo atual.",
);
const STATUS_BALANCED_NO_RESET_REASON = msg(
  "Saldo saudável. Informe a data de renovação para acompanhar o ritmo do ciclo.",
);
const SHORT_WINDOW_FALLBACK_LABEL = msg("Janela 5h");
const MANUAL_SHORT_WINDOW_LABEL = msg("Janela curta");
const MANUAL_READING_LABEL = msg("Leitura manual");
const RENEWING_LABEL = msg("Renovando");

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value * 10) / 10));
}

function hasRenewed(resetsAt: string | null | undefined, nowMs: number): boolean {
  return !!resetsAt && Date.parse(resetsAt) <= nowMs;
}

export function cycleDurationMs(
  cycleKind: TankCycleKind,
  windowDurationMins: number | null | undefined,
): number {
  if (
    typeof windowDurationMins === "number" &&
    Number.isFinite(windowDurationMins) &&
    windowDurationMins > 0
  ) {
    return windowDurationMins * MINUTE_MS;
  }
  if (cycleKind === "monthly") return MONTHLY_DAYS * DAY_MS;
  if (cycleKind === "session") return 5 * HOUR_MS;
  return WEEKLY_DAYS * DAY_MS;
}

export function dailyBaselinePercent(
  cycleKind: TankCycleKind,
  windowDurationMins?: number | null,
): number {
  if (
    typeof windowDurationMins === "number" &&
    Number.isFinite(windowDurationMins) &&
    windowDurationMins >= 24 * 60
  ) {
    return 100 / (windowDurationMins / (24 * 60));
  }
  if (cycleKind === "monthly") return 100 / MONTHLY_DAYS;
  return 100 / WEEKLY_DAYS;
}

export function cycleKindLabel(cycleKind: TankCycleKind): string {
  if (cycleKind === "monthly") return m(CYCLE_MONTHLY_LABEL);
  if (cycleKind === "session") return m(CYCLE_SESSION_LABEL);
  return m(CYCLE_WEEKLY_LABEL);
}

export function cycleExhaustedLabel(cycleKind: TankCycleKind): string {
  if (cycleKind === "monthly") return m(STATUS_QUOTA_EXHAUSTED_MONTHLY_LABEL);
  if (cycleKind === "session") return m(STATUS_QUOTA_EXHAUSTED_SESSION_LABEL);
  return m(STATUS_QUOTA_EXHAUSTED_WEEKLY_LABEL);
}

export function computeExpectedRemainingPercent(
  resetsAt: string | null | undefined,
  durationMs: number,
  nowMs: number,
): number | null {
  if (!resetsAt || !Number.isFinite(durationMs) || durationMs <= 0) return null;
  const resetMs = Date.parse(resetsAt);
  if (!Number.isFinite(resetMs)) return null;
  const remainingMs = resetMs - nowMs;
  if (remainingMs <= 0) return 0;
  return clampPercent((remainingMs / durationMs) * 100);
}

export function computeRecommendedDailyPace(
  remainingPercent: number | null,
  resetsAt: string | null | undefined,
  nowMs: number,
): number | null {
  if (remainingPercent === null || !resetsAt) return null;
  const resetMs = Date.parse(resetsAt);
  if (!Number.isFinite(resetMs) || resetMs <= nowMs) return null;
  const daysLeft = Math.max((resetMs - nowMs) / DAY_MS, 0.25);
  return Math.min(100, Math.round((remainingPercent / daysLeft) * 10) / 10);
}

export function evaluateTankStatus(input: {
  readonly remainingPercent: number | null;
  readonly expectedRemainingPercent: number | null;
  readonly shortWindowRemainingPercent: number | null;
  readonly cycleKind?: TankCycleKind;
}): { readonly status: TankStatus; readonly label: string; readonly reason: string } {
  const {
    remainingPercent,
    expectedRemainingPercent,
    shortWindowRemainingPercent,
    cycleKind = "weekly",
  } = input;

  if (remainingPercent === null) {
    return {
      status: "unconfigured",
      label: m(STATUS_UNCONFIGURED_LABEL),
      reason: m(STATUS_UNCONFIGURED_REASON),
    };
  }

  if (Math.round(remainingPercent) === 0) {
    const hasShortWindowBalance =
      shortWindowRemainingPercent !== null && Math.round(shortWindowRemainingPercent) > 0;
    const reason =
      cycleKind === "session"
        ? m(STATUS_EXHAUSTED_SESSION_REASON)
        : cycleKind === "monthly"
          ? hasShortWindowBalance
            ? m(STATUS_EXHAUSTED_MONTHLY_WITH_SHORT_REASON)
            : m(STATUS_EXHAUSTED_MONTHLY_REASON)
          : hasShortWindowBalance
            ? m(STATUS_EXHAUSTED_WEEKLY_WITH_SHORT_REASON)
            : m(STATUS_EXHAUSTED_WEEKLY_REASON);
    return {
      status: "quota_exhausted",
      label: cycleExhaustedLabel(cycleKind),
      reason,
    };
  }

  const shortCritical =
    shortWindowRemainingPercent !== null &&
    shortWindowRemainingPercent <= SHORT_WINDOW_ATTENTION_PERCENT;
  const lowTank = remainingPercent <= LOW_TANK_THRESHOLD_PERCENT;
  const delta =
    expectedRemainingPercent !== null
      ? Math.round((remainingPercent - expectedRemainingPercent) * 10) / 10
      : null;

  if (lowTank) {
    const pct = Math.round(remainingPercent);
    return {
      status: "needs_attention",
      label: m(STATUS_ATTENTION_LABEL),
      reason: m(
        msg`Tanque baixo (${{ pct }}% restantes). Reserve para tarefas prioritárias até renovar.`,
      ),
    };
  }

  if (shortCritical) {
    const pct = Math.round(shortWindowRemainingPercent);
    return {
      status: "needs_attention",
      label: m(STATUS_ATTENTION_LABEL),
      reason: m(
        msg`Janela curta perto do limite (${{ pct }}% restantes). Reduza o ritmo momentâneo.`,
      ),
    };
  }

  if (delta !== null && delta <= BEHIND_PACE_ATTENTION_DELTA) {
    const gap = Math.abs(Math.round(delta));
    return {
      status: "needs_attention",
      label: m(STATUS_ATTENTION_LABEL),
      reason: m(
        msg`${{ gap }} pp abaixo do ritmo proporcional do ciclo. Risco de esgotar antes da renovação.`,
      ),
    };
  }

  if (delta !== null && delta >= SURPLUS_MONEY_ON_TABLE_DELTA) {
    const surplus = Math.round(delta);
    return {
      status: "money_on_table",
      label: m(STATUS_MONEY_LABEL),
      reason: m(
        msg`+${{ surplus }} pp acima do proporcional restante. Há cota parada para aproveitar antes de renovar.`,
      ),
    };
  }

  return {
    status: "balanced",
    label: m(STATUS_BALANCED_LABEL),
    reason:
      delta !== null
        ? m(STATUS_BALANCED_PACE_REASON)
        : m(STATUS_BALANCED_NO_RESET_REASON),
  };
}

function windowCycleKind(window: ServerProviderUsageWindow): TankCycleKind {
  if (window.kind === "monthly") return "monthly";
  if (window.kind === "weekly") return "weekly";
  if (window.kind === "session") return "session";
  if (typeof window.windowDurationMins === "number") {
    if (window.windowDurationMins >= 28 * 24 * 60) return "monthly";
    if (window.windowDurationMins >= 5 * 24 * 60) return "weekly";
  }
  return "session";
}

function windowRemaining(window: ServerProviderUsageWindow): number {
  return clampPercent(100 - window.usedPercent);
}

/**
 * Antigravity meters Gemini separately from Claude and GPT ("3p-" buckets). The Antigravity tank
 * tracks only Gemini models, so Claude/GPT windows are ignored even when Gemini has no data.
 */
function isAntigravityGeminiWindow(
  window: Pick<ServerProviderUsageWindow, "id" | "label">,
): boolean {
  const id = window.id.trim().toLowerCase();
  const label = window.label.trim().toLowerCase();
  if (id === "3p" || id.startsWith("3p-")) return false;
  if (label.startsWith("claude") || label.startsWith("gpt")) return false;
  if (label.includes("claude") || label.includes("gpt")) return false;
  return id.startsWith("gemini") || label.includes("gemini");
}

/**
 * Selects the primary cycle window (preferring weekly > monthly > session) and any distinct
 * short session window so both long-cycle surplus and short-window bursts are tracked.
 */
export function selectPrimaryAndShortWindows(
  windows: readonly ServerProviderUsageWindow[],
  providerId: TankProviderMeta["id"],
): {
  readonly primary: ServerProviderUsageWindow | null;
  readonly shortWindow: ShortWindowReading | null;
} {
  if (windows.length === 0) return { primary: null, shortWindow: null };

  // For Antigravity, use only Gemini buckets; never fall back to Claude/GPT (3p) quotas.
  const candidates =
    providerId === "antigravity" ? windows.filter(isAntigravityGeminiWindow) : windows;
  if (candidates.length === 0) return { primary: null, shortWindow: null };

  const primary =
    candidates.find(
      (w) => w.kind === "weekly" && (w.id === "seven_day" || !w.id.startsWith("seven_day_")),
    ) ??
    candidates.find((w) => w.kind === "weekly") ??
    candidates.find((w) => w.kind === "monthly") ??
    candidates.find((w) => w.kind === "session") ??
    candidates[0] ??
    null;

  const sessionCandidate = candidates.find((w) => w.kind === "session" && w !== primary) ?? null;

  const shortWindow: ShortWindowReading | null = sessionCandidate
    ? {
        label: sessionCandidate.label || m(SHORT_WINDOW_FALLBACK_LABEL),
        remainingPercent: windowRemaining(sessionCandidate),
        resetsAt: sessionCandidate.resetsAt ?? null,
      }
    : null;

  return { primary, shortWindow };
}

function claudeModelWindows(
  windows: readonly ServerProviderUsageWindow[],
  primary: ServerProviderUsageWindow,
): readonly ModelWindowReading[] {
  return windows
    .filter((w) => w !== primary && w.kind === "weekly" && w.id.startsWith("seven_day_"))
    .map((w) => ({
      label: w.label.replace(/^Weekly · /, ""),
      remainingPercent: windowRemaining(w),
      resetsAt: w.resetsAt ?? null,
    }));
}

export function liveReadingFromWindows(
  providerId: TankProviderMeta["id"],
  windows: readonly ServerProviderUsageWindow[],
  planLabel: string | null,
  notice: string | null,
): LiveQuotaReading | null {
  const { primary, shortWindow } = selectPrimaryAndShortWindows(windows, providerId);
  if (!primary) return null;
  return {
    remainingPercent: windowRemaining(primary),
    cycleKind: windowCycleKind(primary),
    windowDurationMins: primary.windowDurationMins ?? null,
    resetsAt: primary.resetsAt ?? null,
    windowLabel: primary.label || null,
    planLabel,
    shortWindow,
    modelWindows: providerId === "claude" ? claudeModelWindows(windows, primary) : [],
    notice,
  };
}

export function buildTankSnapshot(input: {
  readonly provider: TankProviderMeta;
  readonly live: LiveQuotaReading | null;
  readonly readerNotice: string | null;
  readonly manual: ManualQuotaOverride | null;
  readonly todaySpend: TodaySpendReading;
  readonly nowMs: number;
}): TankSnapshot {
  const { provider, live, readerNotice, todaySpend, nowMs } = input;
  // A manual reading describes one cycle, so it stops counting once that cycle renews.
  const manual = hasRenewed(input.manual?.resetsAt, nowMs) ? null : input.manual;
  const useManual = manual !== null;
  const source = useManual ? "manual" : live !== null ? "live" : "none";

  // After a renewal the last live percentage belongs to the previous cycle.
  const awaitingReading = !useManual && hasRenewed(live?.resetsAt, nowMs);
  const remainingPercent = useManual
    ? clampPercent(manual.remainingPercent)
    : live !== null && !awaitingReading
      ? clampPercent(live.remainingPercent)
      : null;

  const cycleKind: TankCycleKind = useManual
    ? manual.cycleKind
    : live !== null
      ? live.cycleKind
      : provider.defaultCycle;

  const windowDurationMins = useManual ? null : (live?.windowDurationMins ?? null);
  const resetsAt = useManual ? manual.resetsAt : (live?.resetsAt ?? null);
  const cycleExhausted = remainingPercent !== null && Math.round(remainingPercent) === 0;
  const durationMs = cycleDurationMs(cycleKind, windowDurationMins);
  const expectedRemainingPercent = computeExpectedRemainingPercent(resetsAt, durationMs, nowMs);
  const deltaPercent =
    remainingPercent !== null && expectedRemainingPercent !== null
      ? Math.round((remainingPercent - expectedRemainingPercent) * 10) / 10
      : null;

  const reportedShortWindow: ShortWindowReading | null = useManual
    ? manual.shortWindowRemainingPercent !== undefined &&
      manual.shortWindowRemainingPercent !== null &&
      !hasRenewed(manual.shortWindowResetsAt, nowMs)
      ? {
          label: m(MANUAL_SHORT_WINDOW_LABEL),
          remainingPercent: clampPercent(manual.shortWindowRemainingPercent),
          resetsAt: manual.shortWindowResetsAt ?? null,
        }
      : (live?.shortWindow ?? null)
    : (live?.shortWindow ?? null);

  const shortWindow =
    reportedShortWindow && hasRenewed(reportedShortWindow.resetsAt, nowMs)
      ? { ...reportedShortWindow, remainingPercent: null }
      : reportedShortWindow;

  const statusEval = awaitingReading
    ? {
        status: "unconfigured" as const,
        label: m(STATUS_AWAITING_LABEL),
        reason: m(STATUS_AWAITING_REASON),
      }
    : evaluateTankStatus({
        remainingPercent,
        expectedRemainingPercent,
        shortWindowRemainingPercent: shortWindow?.remainingPercent ?? null,
        cycleKind,
      });

  return {
    provider,
    source,
    hasLiveReader: live !== null,
    remainingPercent,
    cycleKind,
    cycleExhausted,
    cycleLabel: cycleKindLabel(cycleKind),
    dailyBaselinePercent: dailyBaselinePercent(cycleKind, windowDurationMins),
    expectedRemainingPercent,
    deltaPercent,
    recommendedDailyPacePercent: computeRecommendedDailyPace(remainingPercent, resetsAt, nowMs),
    resetsAt,
    status: statusEval.status,
    statusLabel: statusEval.label,
    statusReason: statusEval.reason,
    shortWindow,
    modelWindows: (live?.modelWindows ?? []).filter((w) => !hasRenewed(w.resetsAt, nowMs)),
    todaySpend,
    planLabel: live?.planLabel ?? null,
    windowLabel: useManual ? m(MANUAL_READING_LABEL) : (live?.windowLabel ?? null),
    readerNotice,
    manualOverride: manual,
  };
}

export interface MiniTankReading {
  readonly mode: "session" | "cycle_blocked" | "cycle_fallback" | "unconfigured";
  readonly remainingPercent: number | null;
  readonly resetsAt: string | null;
  readonly isCritical: boolean;
}

/** Weekly or monthly balance shown beside the session tank; null when the tank already shows it. */
export function miniCyclePercent(tank: TankSnapshot): number | null {
  return tank.shortWindow !== null && !tank.cycleExhausted ? tank.remainingPercent : null;
}

/**
 * Resolves the reading shown in the compact sidebar mini-card, prioritizing the
 * short session window, capping at 0% when the parent cycle is depleted, and
 * falling back to the primary cycle when no session window exists.
 */
export function resolveMiniTankReading(tank: TankSnapshot): MiniTankReading {
  // An exhausted main cycle blocks new usage even when the short session window still has balance.
  if (tank.cycleExhausted) {
    return {
      mode: "cycle_blocked",
      remainingPercent: 0,
      resetsAt: tank.resetsAt,
      isCritical: true,
    };
  }
  if (tank.shortWindow !== null) {
    const remaining = tank.shortWindow.remainingPercent;
    return {
      mode: "session",
      remainingPercent: remaining,
      resetsAt: tank.shortWindow.resetsAt,
      isCritical: remaining !== null && Math.round(remaining) <= SHORT_WINDOW_ATTENTION_PERCENT,
    };
  }
  if (tank.remainingPercent !== null) {
    const remaining = tank.remainingPercent;
    return {
      mode: tank.cycleKind === "session" ? "session" : "cycle_fallback",
      remainingPercent: remaining,
      resetsAt: tank.resetsAt,
      isCritical: Math.round(remaining) <= LOW_TANK_THRESHOLD_PERCENT,
    };
  }
  return {
    mode: "unconfigured",
    remainingPercent: null,
    resetsAt: null,
    isCritical: false,
  };
}

export function formatPercentPtBr(value: number, maxFractionDigits = 0): string {
  return `${new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: maxFractionDigits > 0 ? maxFractionDigits : 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(value)}%`;
}

export function formatCountdownPtBr(resetsAt: string | null, nowMs: number): string | null {
  if (!resetsAt) return null;
  const resetMs = Date.parse(resetsAt);
  if (!Number.isFinite(resetMs)) return null;
  const diff = resetMs - nowMs;
  if (diff <= 0) return m(RENEWING_LABEL);
  const days = Math.floor(diff / DAY_MS);
  const hours = Math.floor((diff % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((diff % HOUR_MS) / MINUTE_MS);
  if (days > 0) return m(msg`em ${{ days }}d ${{ hours }}h`);
  if (hours > 0) return m(msg`em ${{ hours }}h ${{ minutes }}m`);
  const mins = Math.max(1, minutes);
  return m(msg`em ${{ mins }}m`);
}

export function formatResetDateTimePtBr(resetsAt: string | null): string | null {
  if (!resetsAt) return null;
  const date = new Date(resetsAt);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
