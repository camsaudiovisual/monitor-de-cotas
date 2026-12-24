import type { EnvironmentId } from "@t3tools/contracts";
import { formatTokens, formatUsd } from "@t3tools/shared/usageFormat";
import { T, useGT } from "gt-react";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  CircleDashedIcon,
  CoinsIcon,
  LockIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import { useState } from "react";

import { cn } from "../../lib/utils";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
  BEHIND_PACE_ATTENTION_DELTA,
  LOW_TANK_THRESHOLD_PERCENT,
  SURPLUS_MONEY_ON_TABLE_DELTA,
  formatCountdownPtBr,
  formatPercentPtBr,
  formatResetDateTimePtBr,
} from "./calculations";
import { ManualQuotaDialog } from "./ManualQuotaDialog";
import { useSelectedTankProvider } from "./storage";
import { TankVisual } from "./TankVisual";
import type { TankSnapshot, TankStatus } from "./types";
import { useUsageTanksStrategyData } from "./useUsageTanksData";

function StatusBadge({
  status,
  label,
  size = "default",
}: {
  readonly status: TankStatus;
  readonly label: string;
  readonly size?: "sm" | "default";
}) {
  if (status === "money_on_table") {
    return (
      <Badge variant="warning" size={size}>
        <CoinsIcon className="size-3" aria-hidden />
        <span>{label}</span>
      </Badge>
    );
  }
  if (status === "quota_exhausted") {
    return (
      <Badge variant="error" size={size}>
        <LockIcon className="size-3" aria-hidden />
        <span>{label}</span>
      </Badge>
    );
  }
  if (status === "needs_attention") {
    return (
      <Badge variant="error" size={size}>
        <AlertTriangleIcon className="size-3" aria-hidden />
        <span>{label}</span>
      </Badge>
    );
  }
  if (status === "balanced") {
    return (
      <Badge variant="success" size={size}>
        <CheckCircle2Icon className="size-3" aria-hidden />
        <span>{label}</span>
      </Badge>
    );
  }
  return (
    <Badge variant="outline" size={size}>
      <CircleDashedIcon className="size-3" aria-hidden />
      <span>{label}</span>
    </Badge>
  );
}

export function UsageStrategyTab({
  selectedEnvironmentIds,
  now,
}: {
  readonly selectedEnvironmentIds: ReadonlySet<EnvironmentId> | null;
  readonly now: number;
}) {
  const gt = useGT();
  const { tanks, nowMs } = useUsageTanksStrategyData({
    selectedEnvironmentIds,
    nowMs: now,
  });
  const [selectedId, setSelectedId] = useSelectedTankProvider();
  const [adjustOpen, setAdjustOpen] = useState(false);

  const selected = tanks.find((tank) => tank.provider.id === selectedId) ?? tanks[0]!;
  const hasLevel = selected.remainingPercent !== null;
  const roundedRemaining = hasLevel ? Math.round(selected.remainingPercent) : null;
  const isHeroCritical =
    selected.remainingPercent !== null && selected.remainingPercent <= LOW_TANK_THRESHOLD_PERCENT;
  const countdown = formatCountdownPtBr(selected.resetsAt, nowMs);
  const resetDateTime = formatResetDateTimePtBr(selected.resetsAt);
  const shortRemaining = selected.shortWindow?.remainingPercent ?? null;
  const shortCountdown = selected.shortWindow
    ? formatCountdownPtBr(selected.shortWindow.resetsAt, nowMs)
    : null;

  const deltaInfo = (() => {
    const rawDelta = selected.deltaPercent;
    if (rawDelta === null) {
      return { text: gt`Sem referência de renovação`, className: "text-muted-foreground" };
    }
    const rounded = Math.round(rawDelta);
    if (isHeroCritical) {
      return {
        text:
          rounded >= 0
            ? gt`+${{ delta: rounded }} pp do ritmo (tanque baixo)`
            : gt`${{ delta: rounded }} pp do ritmo`,
        className: "text-muted-foreground",
      };
    }
    if (rawDelta >= SURPLUS_MONEY_ON_TABLE_DELTA) {
      return {
        text: gt`+${{ delta: rounded }} pp acima do ritmo`,
        className: "text-warning-foreground",
      };
    }
    if (rawDelta <= BEHIND_PACE_ATTENTION_DELTA) {
      return {
        text: gt`${{ delta: rounded }} pp abaixo do ritmo`,
        className: "text-error-foreground",
      };
    }
    if (rounded < 0) {
      return {
        text: gt`${{ delta: rounded }} pp do ritmo ideal`,
        className: "text-muted-foreground",
      };
    }
    return {
      text: gt`Equilibrado no ciclo`,
      className: "text-success-foreground",
    };
  })();

  const formatTodayPrimary = (snapshot: TankSnapshot): string => {
    if (!snapshot.todaySpend.hasRecords) return "-";
    if (snapshot.todaySpend.costUsd > 0) {
      return formatUsd(snapshot.todaySpend.costUsd, "pt-BR");
    }
    const tokens = formatTokens(snapshot.todaySpend.totalTokens, "pt-BR");
    return gt`${{ tokens }} tokens`;
  };

  const formatTodayCompact = (snapshot: TankSnapshot): string => {
    if (!snapshot.todaySpend.hasRecords) {
      const base = formatPercentPtBr(snapshot.dailyBaselinePercent, 1);
      return gt`Base ${{ base }}/d`;
    }
    if (snapshot.todaySpend.costUsd > 0) {
      const usd = formatUsd(snapshot.todaySpend.costUsd, "pt-BR");
      return gt`Hoje ${{ usd }}`;
    }
    const tokens = formatTokens(snapshot.todaySpend.totalTokens, "pt-BR");
    return gt`Hoje ${{ tokens }}`;
  };

  const dailyBaseLabel = formatPercentPtBr(selected.dailyBaselinePercent, 2);
  const recommendedPaceLabel =
    selected.recommendedDailyPacePercent !== null
      ? formatPercentPtBr(selected.recommendedDailyPacePercent, 1)
      : null;
  const todayTokensLabel =
    selected.todaySpend.hasRecords && selected.todaySpend.totalTokens > 0
      ? formatTokens(selected.todaySpend.totalTokens, "pt-BR")
      : null;

  return (
    <div className="flex flex-col gap-5">
      {/* Main Hero Tank Panel */}
      <section
        aria-label={gt`Detalhes do tanque ${{ provider: selected.provider.name }}`}
        className="rounded-xl border border-border/60 bg-card p-5 sm:p-6"
      >
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_minmax(0,1fr)] md:items-center">
          <TankVisual
            size="hero"
            providerName={selected.provider.name}
            remainingPercent={selected.remainingPercent}
            expectedRemainingPercent={selected.expectedRemainingPercent}
            status={selected.status}
            palette={selected.provider.palette}
            cycleLabel={gt`${{ cycle: selected.cycleLabel }} · ${{ base: dailyBaseLabel }}/dia`}
          />

          <div className="flex min-w-0 flex-col">
            {/* Top provider header + status + Adjust button */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <ProviderInstanceIcon
                  driverKind={selected.provider.driverKind}
                  displayName={selected.provider.name}
                  className="size-6"
                  iconClassName="size-5 text-foreground/90"
                  indicatorBackground="var(--card)"
                />
                <h2 className="text-base font-semibold text-foreground">
                  {selected.provider.name}
                </h2>
                <StatusBadge status={selected.status} label={selected.statusLabel} />
                <Badge variant="secondary" size="sm">
                  {selected.source === "manual"
                    ? gt`Manual`
                    : selected.source === "live"
                      ? gt`Automático`
                      : gt`Sem leitor`}
                </Badge>
              </div>

              <Button
                type="button"
                variant={hasLevel ? "outline" : "default"}
                size="sm"
                onClick={() => setAdjustOpen(true)}
              >
                <SlidersHorizontalIcon className="size-3.5" aria-hidden />
                <span>{hasLevel ? gt`Ajustar leitura` : gt`Calibrar tanque`}</span>
              </Button>
            </div>

            {/* Hero KPI */}
            <div className="mt-4 flex flex-wrap items-baseline gap-2.5">
              <span
                className={cn(
                  "text-5xl leading-none font-semibold tracking-tight tabular-nums",
                  !hasLevel
                    ? "text-muted-foreground"
                    : isHeroCritical
                      ? "text-error-foreground"
                      : "text-foreground",
                )}
              >
                {roundedRemaining !== null ? `${roundedRemaining}%` : "-"}
              </span>
              <span className="text-sm font-normal text-muted-foreground">
                {roundedRemaining !== null ? (
                  selected.status === "quota_exhausted" ? (
                    <T>restantes · ciclo esgotado</T>
                  ) : (
                    <T>restantes no tanque</T>
                  )
                ) : (
                  <T>sem leitura ativa</T>
                )}
              </span>
            </div>

            <p className="mt-2 text-sm text-muted-foreground">{selected.statusReason}</p>
            {selected.status === "quota_exhausted" ? (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2.5 rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2.5 text-xs leading-relaxed text-error-foreground"
              >
                <LockIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {selected.shortWindow && shortRemaining !== null ? (
                    gt`O tanque está bloqueado até a renovação. ${{ short: selected.shortWindow.label }} ainda tem ${{ pct: Math.round(shortRemaining) }}% restantes, mas a cota do ciclo está esgotada.`
                  ) : (
                    <T>O tanque está bloqueado até a renovação do ciclo.</T>
                  )}
                </span>
              </div>
            ) : null}
            {selected.readerNotice && selected.source !== "live" ? (
              <p className="mt-1 text-xs text-muted-foreground/80">
                {gt`Leitor nativo: ${{ notice: selected.readerNotice }}`}
              </p>
            ) : null}

            {/* 3-Column Telemetry Strip */}
            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-border/60 pt-4 sm:grid-cols-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-2xs text-muted-foreground">
                  <T>Gasto hoje</T>
                </span>
                <span className="text-lg font-semibold text-foreground tabular-nums">
                  {formatTodayPrimary(selected)}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {todayTokensLabel
                    ? gt`${{ tokens: todayTokensLabel }} tokens`
                    : gt`Sem consumo registrado hoje`}
                </span>
              </div>

              <div className="flex flex-col gap-0.5">
                <span className="text-2xs text-muted-foreground">
                  <T>Cota-base e ritmo</T>
                </span>
                <span className="text-lg font-semibold text-foreground tabular-nums">
                  {gt`${{ base: dailyBaseLabel }}/dia`}
                </span>
                <span className={cn("text-xs tabular-nums", deltaInfo.className)}>
                  {recommendedPaceLabel
                    ? gt`${{ delta: deltaInfo.text }} · Folga ${{ pace: recommendedPaceLabel }}/d`
                    : deltaInfo.text}
                </span>
              </div>

              <div className="flex flex-col gap-0.5">
                <span className="text-2xs text-muted-foreground">
                  <T>Próxima renovação</T>
                </span>
                <span className="text-lg font-semibold text-foreground tabular-nums">
                  {countdown ?? gt`Não informada`}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {resetDateTime ?? gt`Defina em Ajustar leitura`}
                </span>
              </div>
            </div>

            {/* Conditional Short Window Strip (e.g. 5-hour session limit) */}
            {selected.shortWindow ? (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-border/50 bg-muted/35 px-3 py-2 text-xs">
                <span className="font-medium text-muted-foreground">
                  {selected.shortWindow.label}
                </span>
                <div
                  aria-hidden
                  className="relative h-1.5 min-w-20 flex-1 overflow-hidden rounded-full bg-background/80"
                >
                  <div
                    className="ease-drawer absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 motion-reduce:transition-none"
                    style={{
                      width: `${shortRemaining ?? 0}%`,
                      backgroundColor:
                        shortRemaining !== null && shortRemaining <= LOW_TANK_THRESHOLD_PERCENT
                          ? "var(--destructive)"
                          : selected.provider.palette.fill,
                    }}
                  />
                </div>
                <span
                  className={cn(
                    "font-semibold tabular-nums",
                    shortRemaining !== null && shortRemaining <= LOW_TANK_THRESHOLD_PERCENT
                      ? "text-error-foreground"
                      : "text-foreground",
                  )}
                >
                  {shortRemaining !== null
                    ? gt`${{ pct: Math.round(shortRemaining) }}% restantes`
                    : gt`Aguardando leitura`}
                </span>
                {shortCountdown ? (
                  <span className="text-muted-foreground tabular-nums">· {shortCountdown}</span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Bottom Selectable Tank Cards */}
      <section
        aria-label={gt`Tanques por provedor`}
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        {tanks.map((tank) => {
          const isSelected = tank.provider.id === selected.provider.id;
          const cardHasLevel = tank.remainingPercent !== null;
          const rounded = cardHasLevel ? Math.round(tank.remainingPercent) : null;
          const cardCountdown = formatCountdownPtBr(tank.resetsAt, nowMs);

          return (
            <button
              key={tank.provider.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelectedId(tank.provider.id)}
              className={cn(
                "relative flex min-w-0 cursor-pointer flex-col gap-3 overflow-hidden rounded-xl border p-3.5 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                isSelected
                  ? "border-foreground/30 bg-secondary/45"
                  : "border-border/60 bg-card hover:border-border hover:bg-card/80",
              )}
            >
              {/* Top provider accent bar on selected card */}
              {isSelected ? (
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-0 h-[2px]"
                  style={{ backgroundColor: tank.provider.palette.fill }}
                />
              ) : null}

              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <ProviderInstanceIcon
                    driverKind={tank.provider.driverKind}
                    displayName={tank.provider.name}
                    className="size-4 shrink-0"
                    iconClassName="size-4 text-foreground/85"
                    indicatorBackground={isSelected ? "var(--secondary)" : "var(--card)"}
                  />
                  <span className="truncate text-xs font-medium text-foreground">
                    {tank.provider.name}
                  </span>
                </span>
                {tank.source === "manual" ? (
                  <span className="shrink-0 text-3xs text-muted-foreground">
                    <T>Manual</T>
                  </span>
                ) : null}
              </div>

              <div className="flex items-stretch gap-3">
                <TankVisual
                  size="card"
                  providerName={tank.provider.name}
                  remainingPercent={tank.remainingPercent}
                  expectedRemainingPercent={tank.expectedRemainingPercent}
                  status={tank.status}
                  palette={tank.provider.palette}
                  decorative
                />

                <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                  <span
                    className={cn(
                      "text-2xl leading-none font-semibold tabular-nums",
                      rounded === null
                        ? "text-muted-foreground"
                        : rounded <= LOW_TANK_THRESHOLD_PERCENT
                          ? "text-error-foreground"
                          : "text-foreground",
                    )}
                  >
                    {rounded !== null ? `${rounded}%` : "-"}
                  </span>

                  <div className="flex flex-col gap-0.5">
                    <span className="truncate text-2xs text-muted-foreground tabular-nums">
                      {formatTodayCompact(tank)}
                    </span>
                    <span className="truncate text-2xs text-muted-foreground/85 tabular-nums">
                      {cardCountdown ?? (cardHasLevel ? gt`Sem renovação` : gt`Calibrar cota`)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-auto flex items-center justify-between gap-2 pt-0.5">
                <StatusBadge status={tank.status} label={tank.statusLabel} size="sm" />
              </div>
            </button>
          );
        })}
      </section>

      <ManualQuotaDialog open={adjustOpen} onOpenChange={setAdjustOpen} snapshot={selected} />
    </div>
  );
}
