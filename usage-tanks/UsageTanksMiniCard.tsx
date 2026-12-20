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
      title={gt`Cota da sessão`}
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
      <div className="grid grid-cols-3 gap-1 px-0.5">
        {tanks.map((tank) => {
          const reading = resolveMiniTankReading(tank);
          const isBlocked = reading.mode === "cycle_blocked";
          const blockedLabel = isBlocked ? cycleExhaustedLabel(tank.cycleKind) : null;
          const hasLevel = reading.remainingPercent !== null;
          const rounded = hasLevel ? Math.round(reading.remainingPercent) : null;
          const cycleRounded =
            tank.remainingPercent !== null ? Math.round(tank.remainingPercent) : null;
          const sessionRounded =
            tank.shortWindow !== null ? Math.round(tank.shortWindow.remainingPercent) : null;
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

          const tileAria = isBlocked
            ? gt`${{ provider: tank.provider.name }}: ${{ status: blockedLabel ?? "" }} (0%). Abrir Estratégia de Uso`
            : reading.mode === "session" && rounded !== null
              ? gt`${{ provider: tank.provider.name }}: ${{ pct: rounded }}% restantes na sessão. Abrir Estratégia de Uso`
              : reading.mode === "cycle_fallback" && rounded !== null
                ? gt`${{ provider: tank.provider.name }}: ${{ pct: rounded }}% restantes (${{ cycle: tank.cycleLabel }}). Abrir Estratégia de Uso`
                : gt`${{ provider: tank.provider.name }}: sem leitura (${{ status: tank.statusLabel }}). Abrir Estratégia de Uso`;

          return (
            <Tooltip key={tank.provider.id}>
              <TooltipTrigger
                render={
                  <Link
                    to="/usage"
                    hash="strategy"
                    onClick={() => setSelectedTankProvider(tank.provider.id)}
                    aria-label={tileAria}
                    className="group relative flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-lg px-1 py-1.5 outline-none transition-colors hover:bg-black/[0.04] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring active:bg-black/[0.07] dark:hover:bg-white/[0.06] dark:active:bg-white/[0.1]"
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
                  className="size-3.5"
                  iconClassName="size-3.5 text-foreground/85"
                  indicatorBackground="var(--popover)"
                />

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

                <span className="max-w-full truncate text-3xs leading-none text-muted-foreground group-hover:text-foreground">
                  {tank.provider.shortName}
                </span>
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
                      <T>Renovando agora</T>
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
