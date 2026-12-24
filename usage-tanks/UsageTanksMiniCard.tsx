import { Link } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { ChevronRightIcon } from "lucide-react";

import { cn } from "../../lib/utils";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { ThreadDetailsSection } from "../chat/ThreadDetailsSection";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../ui/tooltip";
import {
  cycleExhaustedLabel,
  formatCountdownPtBr,
  formatResetDateTimePtBr,
  LOW_TANK_THRESHOLD_PERCENT,
  miniCyclePercent,
  resolveMiniTankReading,
} from "./calculations";
import { setSelectedTankProvider } from "./storage";
import { TankVisual } from "./TankVisual";
import { useUsageTanksMiniData } from "./useUsageTanksData";

export function UsageTanksMiniCard() {
  const gt = useGT();
  const { tanks, nowMs } = useUsageTanksMiniData();

  return (
    <ThreadDetailsSection
      headingId="thread-details-quota-tanks-heading"
      title={gt`Cotas`}
      showHeading
      separated={false}
      actions={
        <Link
          to="/usage"
          hash="strategy"
          className="inline-flex items-center gap-0.5 rounded-sm text-2xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <span>
            <T>Estratégia</T>
          </span>
          <ChevronRightIcon className="size-3" aria-hidden />
        </Link>
      }
    >
      <div className="mx-auto grid w-full max-w-60 grid-cols-3 gap-1 px-0.5">
        {tanks.map((tank) => {
          const reading = resolveMiniTankReading(tank);
          const isBlocked = reading.mode === "cycle_blocked";
          const blockedLabel = isBlocked ? cycleExhaustedLabel(tank.cycleKind) : null;
          const hasLevel = reading.remainingPercent !== null;
          const rounded = hasLevel ? Math.round(reading.remainingPercent) : null;
          const cycleRounded =
            tank.remainingPercent !== null ? Math.round(tank.remainingPercent) : null;
          const sessionRounded =
            tank.shortWindow?.remainingPercent != null
              ? Math.round(tank.shortWindow.remainingPercent)
              : null;
          const sideCycle = miniCyclePercent(tank);
          const sideCycleRounded = sideCycle !== null ? Math.round(sideCycle) : null;
          const isCycleLow =
            sideCycleRounded !== null && sideCycleRounded <= LOW_TANK_THRESHOLD_PERCENT;
          const cycleName = tank.cycleKind === "monthly" ? gt`mês` : gt`semana`;
          const resetMs = reading.resetsAt ? Date.parse(reading.resetsAt) : Number.NaN;
          const isRenewing = Number.isFinite(resetMs) && resetMs <= nowMs;
          const countdown = isRenewing ? null : formatCountdownPtBr(reading.resetsAt, nowMs);
          const resetDate = isRenewing ? null : formatResetDateTimePtBr(reading.resetsAt);
          const showDot = reading.isCritical;
          const visualStatus =
            reading.mode === "unconfigured"
              ? "unconfigured"
              : reading.isCritical
                ? "needs_attention"
                : "balanced";

          const awaitingLabel = isRenewing ? gt`aguardando leitura` : gt`sem leitura`;
          const readingAria = isBlocked
            ? gt`${{ provider: tank.provider.name }}: ${{ status: blockedLabel ?? "" }} (0%). Abrir Estratégia de Uso`
            : reading.mode === "session" && rounded !== null
              ? gt`${{ provider: tank.provider.name }}: ${{ pct: rounded }}% restantes na sessão. Abrir Estratégia de Uso`
              : reading.mode === "cycle_fallback" && rounded !== null
                ? gt`${{ provider: tank.provider.name }}: ${{ pct: rounded }}% restantes (${{ cycle: tank.cycleLabel }}). Abrir Estratégia de Uso`
                : gt`${{ provider: tank.provider.name }}: ${{ status: awaitingLabel }}. Abrir Estratégia de Uso`;
          const tileAria = [
            readingAria,
            sideCycleRounded !== null ? `${cycleName}: ${sideCycleRounded}%` : null,
            countdown ? gt`Renova ${{ countdown }}` : null,
          ]
            .filter(Boolean)
            .join(". ");

          return (
            <Tooltip key={tank.provider.id}>
              <TooltipTrigger
                render={
                  <Link
                    to="/usage"
                    hash="strategy"
                    onClick={() => setSelectedTankProvider(tank.provider.id)}
                    aria-label={tileAria}
                    className="relative flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-lg px-1 py-1.5 outline-none transition-colors hover:bg-black/[0.04] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:bg-black/[0.07] dark:hover:bg-white/[0.06] dark:active:bg-white/[0.1]"
                  />
                }
              >
                {showDot ? (
                  <span
                    aria-hidden
                    className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-error"
                  />
                ) : null}

                <ProviderInstanceIcon
                  driverKind={tank.provider.driverKind}
                  displayName={tank.provider.name}
                  className="size-5"
                  iconClassName="size-5 text-foreground/85"
                  indicatorBackground="var(--popover)"
                />

                <span className="relative">
                  <TankVisual
                    size="mini"
                    providerName={tank.provider.name}
                    remainingPercent={reading.remainingPercent}
                    expectedRemainingPercent={null}
                    status={visualStatus}
                    palette={tank.provider.palette}
                    cycleBlocked={isBlocked}
                    decorative
                  />
                  {sideCycle !== null ? (
                    <span
                      aria-hidden
                      className={cn(
                        "absolute inset-y-0 left-full ml-1 w-1.5 overflow-hidden rounded-sm border bg-background/85",
                        isCycleLow ? "border-destructive/75" : "border-border/80",
                      )}
                    >
                      <span
                        className="absolute inset-x-0 bottom-0"
                        style={{
                          height: `${sideCycle}%`,
                          backgroundImage: isCycleLow
                            ? "linear-gradient(var(--destructive), var(--destructive))"
                            : `linear-gradient(to top, ${tank.provider.palette.deep}, ${tank.provider.palette.fill})`,
                        }}
                      />
                    </span>
                  ) : null}
                </span>

                {blockedLabel ? (
                  <span className="max-w-full text-center text-4xs leading-tight font-bold tracking-wide text-error-foreground uppercase">
                    {blockedLabel}
                  </span>
                ) : null}

                <span
                  className={cn(
                    "text-2xs leading-none font-semibold tabular-nums",
                    !hasLevel
                      ? "text-muted-foreground"
                      : reading.isCritical
                        ? "text-error-foreground"
                        : "text-foreground",
                  )}
                >
                  {rounded !== null ? `${rounded}%` : "-"}
                </span>

                {countdown || isRenewing ? (
                  <span className="text-center text-3xs leading-tight text-muted-foreground tabular-nums">
                    {isRenewing ? (
                      <T>Aguardando leitura</T>
                    ) : (
                      <>
                        <span className="block">
                          <T>renova</T>
                        </span>
                        <span className="block whitespace-nowrap">{countdown}</span>
                      </>
                    )}
                  </span>
                ) : null}

                {sideCycleRounded !== null ? (
                  <span
                    className={cn(
                      "text-3xs leading-none whitespace-nowrap tabular-nums",
                      isCycleLow ? "font-semibold text-error-foreground" : "text-muted-foreground",
                    )}
                  >
                    {cycleName} {sideCycleRounded}%
                  </span>
                ) : null}
              </TooltipTrigger>

              <TooltipPopup side="top" sideOffset={8}>
                <div className="flex flex-col gap-0.5 text-xs">
                  <span className="font-medium text-foreground">
                    {isBlocked
                      ? gt`${{ provider: tank.provider.name }} · ${{ status: blockedLabel ?? "" }}`
                      : reading.mode === "session" && rounded !== null
                        ? gt`${{ provider: tank.provider.name }} · ${{ pct: rounded }}% na sessão`
                        : reading.mode === "cycle_fallback" && rounded !== null
                          ? gt`${{ provider: tank.provider.name }} · ${{ pct: rounded }}% (${{ cycle: tank.cycleLabel }})`
                          : gt`${{ provider: tank.provider.name }} · Sem leitura`}
                  </span>
                  {reading.mode === "cycle_fallback" ? (
                    <span className="text-muted-foreground">
                      {tank.source === "manual"
                        ? gt`Sem janela de sessão · Manual`
                        : gt`Sem janela de sessão`}
                    </span>
                  ) : null}
                  {isRenewing ? (
                    <span className="text-muted-foreground">
                      <T>Já renovou. Aguardando nova leitura.</T>
                    </span>
                  ) : countdown ? (
                    <span className="text-muted-foreground tabular-nums">
                      {resetDate
                        ? gt`Renova ${{ countdown }} (${{ resetDate }})`
                        : gt`Renova ${{ countdown }}`}
                    </span>
                  ) : null}
                  {isBlocked && sessionRounded !== null ? (
                    <span className="text-muted-foreground tabular-nums">
                      {gt`Sessão: ${{ pct: sessionRounded }}% restantes (bloqueada pelo ciclo)`}
                    </span>
                  ) : reading.mode === "session" &&
                    tank.shortWindow !== null &&
                    cycleRounded !== null ? (
                    <span className="text-muted-foreground tabular-nums">
                      {gt`${{ cycle: tank.cycleLabel }}: ${{ pct: cycleRounded }}% restantes · ${{ status: tank.statusLabel }}`}
                    </span>
                  ) : null}
                  {tank.modelWindows.map((window) => (
                    <span key={window.label} className="text-muted-foreground tabular-nums">
                      {gt`${{ model: window.label }}: ${{ pct: Math.round(window.remainingPercent) }}% restantes na semana`}
                    </span>
                  ))}
                  <span className="pt-0.5 text-2xs text-muted-foreground/80">
                    <T>Clique para abrir Estratégia de Uso</T>
                  </span>
                </div>
              </TooltipPopup>
            </Tooltip>
          );
        })}
      </div>
    </ThreadDetailsSection>
  );
}
