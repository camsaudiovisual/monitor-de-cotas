import { useGT } from "gt-react";
import { LockIcon, XIcon } from "lucide-react";
import type { CSSProperties } from "react";

import { cn } from "../../lib/utils";
import { formatPercentPtBr } from "./calculations";
import type { TankProviderPalette, TankStatus } from "./types";

interface TankVisualProps {
  readonly size: "mini" | "card" | "hero";
  readonly providerName: string;
  readonly remainingPercent: number | null;
  readonly expectedRemainingPercent: number | null;
  readonly status: TankStatus;
  readonly palette: TankProviderPalette;
  readonly cycleLabel?: string;
  readonly decorative?: boolean;
  readonly cycleBlocked?: boolean;
  readonly className?: string;
}

const HERO_TICKS = [100, 75, 50, 25, 0] as const;
const VESSEL_INSET_SHADOW: CSSProperties = {
  boxShadow: "inset 0 2px 6px rgb(0 0 0 / 0.45)",
};
const PACE_LINE_SHADOW: CSSProperties = {
  filter: "drop-shadow(0 1px 1px rgb(0 0 0 / 0.7))",
};

export function TankVisual({
  size,
  providerName,
  remainingPercent,
  expectedRemainingPercent,
  status,
  palette,
  cycleLabel,
  decorative: decorativeProp,
  cycleBlocked,
  className,
}: TankVisualProps) {
  // Not a parameter default: React Compiler cannot reorder the comparison.
  const decorative = decorativeProp ?? size !== "hero";
  const gt = useGT();
  const level = remainingPercent !== null ? Math.max(0, Math.min(100, remainingPercent)) : 0;
  const hasLevel = remainingPercent !== null;
  const isDepleted = hasLevel && level === 0;
  const blocked = cycleBlocked ?? status === "quota_exhausted";
  const pace =
    expectedRemainingPercent !== null ? Math.max(0, Math.min(100, expectedRemainingPercent)) : null;

  const roundedLevel = Math.round(level);
  const roundedPace = pace !== null ? Math.round(pace) : null;
  const ariaLabel = blocked
    ? gt`${{ provider: providerName }}: cota do ciclo esgotada (0% restantes)`
    : hasLevel
      ? roundedPace !== null
        ? gt`${{ provider: providerName }}: ${{ level: roundedLevel }}% restantes, ritmo esperado ${{ pace: roundedPace }}%`
        : gt`${{ provider: providerName }}: ${{ level: roundedLevel }}% restantes`
      : gt`${{ provider: providerName }}: sem leitura configurada`;

  const deltaZone =
    size === "hero" &&
    !blocked &&
    hasLevel &&
    pace !== null &&
    Math.abs(level - pace) >= 2 &&
    (status === "money_on_table" || status === "needs_attention")
      ? {
          bottom: `${Math.min(level, pace)}%`,
          height: `${Math.abs(level - pace)}%`,
          color: status === "money_on_table" ? "var(--warning)" : "var(--destructive)",
        }
      : null;

  const liquidStyle: CSSProperties = {
    height: size === "mini" && level > 0 ? `max(${level}%, 3px)` : `${level}%`,
    backgroundImage: `linear-gradient(to top, ${palette.deep}, ${palette.fill})`,
    opacity: size === "mini" ? 0.9 : 0.85,
  };

  const vesselBorderClass = !hasLevel
    ? "border-dashed border-border"
    : blocked
      ? "border-destructive/75"
      : isDepleted
        ? "border-destructive/55"
        : size === "hero"
          ? "border-border"
          : size === "card"
            ? "border-border/75"
            : "border-border/80";

  const vesselSizeClass =
    size === "hero"
      ? "h-[216px] w-28 rounded-xl border"
      : size === "card"
        ? "h-[92px] w-11 rounded-lg border"
        : "h-11 w-7 rounded-sm border";

  const vesselA11yProps = decorative
    ? { "aria-hidden": true as const }
    : hasLevel
      ? {
          role: "meter" as const,
          "aria-label": ariaLabel,
          "aria-valuemin": 0,
          "aria-valuemax": 100,
          "aria-valuenow": roundedLevel,
          "aria-valuetext": formatPercentPtBr(roundedLevel),
        }
      : {
          role: "img" as const,
          "aria-label": ariaLabel,
        };

  const vessel = (
    <div
      {...vesselA11yProps}
      style={VESSEL_INSET_SHADOW}
      className={cn(
        "relative shrink-0 overflow-hidden bg-background/85",
        vesselSizeClass,
        vesselBorderClass,
        size !== "hero" && className,
      )}
    >
      {/* Unconfigured diagonal guide with legible dark-mode contrast */}
      {!hasLevel ? (
        <div
          aria-hidden
          className="absolute inset-0"
          style={{
            backgroundImage:
              "repeating-linear-gradient(135deg, transparent 0 4px, color-mix(in srgb, var(--foreground) 11%, transparent) 4px 5px, transparent 5px 11px)",
          }}
        />
      ) : null}

      {/* Blocked cycle: red guide hatch, empty vessel until the cycle renews */}
      {blocked ? (
        <>
          <div
            aria-hidden
            className="absolute inset-0"
            style={{
              backgroundImage:
                "repeating-linear-gradient(135deg, transparent 0 4px, rgb(240 82 77 / 0.24) 4px 5px, transparent 5px 10px), linear-gradient(to top, rgb(240 82 77 / 0.14), transparent 45%)",
            }}
          />
          {size === "hero" ? (
            <div aria-hidden className="absolute inset-0 grid place-items-center">
              <span className="grid size-11 place-items-center rounded-xl border border-destructive/55 bg-destructive/15 text-error-foreground shadow-lg backdrop-blur-sm">
                <LockIcon className="size-5" />
              </span>
            </div>
          ) : null}
        </>
      ) : null}

      {/* Liquid column anchored to bottom: 100% = full to top, 0% = empty */}
      {hasLevel && !blocked ? (
        <div
          aria-hidden
          className="ease-drawer absolute inset-x-0 bottom-0 transition-[height] duration-500 motion-reduce:transition-none"
          style={liquidStyle}
        >
          {level > 0 ? (
            <>
              <div
                className={cn(
                  "absolute inset-x-0 top-0",
                  size === "mini" ? "h-[1.5px]" : "h-[2px]",
                )}
                style={{ backgroundColor: palette.meniscus }}
              />
              <div
                className="absolute inset-x-0 top-[2px] h-1"
                style={{
                  backgroundImage:
                    "linear-gradient(to bottom, rgb(255 255 255 / 14%), transparent)",
                }}
              />
            </>
          ) : null}
        </div>
      ) : null}

      {/* Hero delta hatching between actual remaining level and proportional cycle pace */}
      {deltaZone ? (
        <div
          aria-hidden
          className="ease-drawer pointer-events-none absolute inset-x-0 opacity-20 transition-[bottom,height] duration-500 motion-reduce:transition-none"
          style={{
            bottom: deltaZone.bottom,
            height: deltaZone.height,
            backgroundImage: `repeating-linear-gradient(135deg, transparent 0 1px, ${deltaZone.color} 1px 2px, transparent 2px 50%)`,
            backgroundSize: "7px 7px",
          }}
        />
      ) : null}

      {/* Calibrated internal tick marks */}
      {size === "mini" ? (
        <span
          aria-hidden
          className="pointer-events-none absolute right-0 bottom-1/2 h-px w-1.5 bg-foreground/18"
        />
      ) : (
        <>
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-0 bottom-1/4 h-px bg-foreground/18",
              size === "hero" ? "w-2" : "w-1.5",
            )}
          />
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-0 bottom-1/2 h-px bg-foreground/25",
              size === "hero" ? "w-3" : "w-2",
            )}
          />
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute left-0 bottom-3/4 h-px bg-foreground/18",
              size === "hero" ? "w-2" : "w-1.5",
            )}
          />
        </>
      )}

      {/* Proportional cycle pace marker */}
      {pace !== null ? (
        <span
          aria-hidden
          className={cn(
            "ease-drawer pointer-events-none absolute inset-x-0 transition-[bottom] duration-500 motion-reduce:transition-none",
            size === "mini"
              ? "h-px bg-foreground/90"
              : "border-t border-dashed border-foreground/85",
          )}
          style={{
            bottom: `clamp(1px, ${pace}%, calc(100% - 2px))`,
            ...PACE_LINE_SHADOW,
          }}
        />
      ) : null}
    </div>
  );

  if (size !== "hero") {
    if (!blocked) return vessel;
    const isCard = size === "card";
    const badgeBox = isCard ? "size-5 -top-2" : "size-4 -top-1.5";
    const badgeIcon = isCard ? "size-2.5" : "size-2";
    return (
      <div className={cn("relative inline-flex shrink-0", isCard && className)}>
        <span
          aria-hidden
          className="pointer-events-none absolute -inset-1 rounded-lg bg-destructive/25 blur-md motion-safe:animate-pulse"
        />
        {vessel}
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute z-10 grid place-items-center rounded-md border border-destructive/65 bg-popover text-error-foreground shadow-xs",
            badgeBox,
            isCard ? "-left-2.5" : "-left-2",
          )}
        >
          <XIcon className={cn(badgeIcon, "stroke-2")} />
        </span>
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute z-10 grid place-items-center rounded-full bg-destructive text-white shadow-sm ring-2 ring-popover",
            badgeBox,
            isCard ? "-right-2.5" : "-right-2",
          )}
        >
          <LockIcon className={badgeIcon} />
        </span>
      </div>
    );
  }

  const clampedBadgeBottom = pace !== null ? Math.max(8, Math.min(92, pace)) : null;

  return (
    <div className={cn("flex items-start justify-center gap-2", className)}>
      {/* Left channel: fixed scale ticks */}
      <div
        aria-hidden
        className="flex h-[216px] w-8 flex-col justify-between py-0.5 text-end select-none"
      >
        {HERO_TICKS.map((tick) => (
          <span key={tick} className="text-3xs leading-none text-muted-foreground/70 tabular-nums">
            {tick}%
          </span>
        ))}
      </div>

      {/* Center channel: cylinder + mathematically centered cycle caption */}
      <div className="relative flex w-28 flex-col items-center">
        {blocked ? (
          <span
            aria-hidden
            className="pointer-events-none absolute top-0 left-1/2 h-[216px] w-28 -translate-x-1/2 rounded-xl bg-destructive/25 blur-lg motion-safe:animate-pulse"
          />
        ) : null}
        {vessel}
        {cycleLabel ? (
          <span className="mt-2 text-center text-3xs text-muted-foreground">{cycleLabel}</span>
        ) : null}
      </div>

      {/* Right channel: dedicated callout for proportional pace (no collision with scale ticks) */}
      <div aria-hidden className="relative h-[216px] w-20 select-none">
        {roundedPace !== null && clampedBadgeBottom !== null ? (
          <span
            className="ease-drawer absolute left-0 flex translate-y-1/2 items-center gap-1 transition-[bottom] duration-500 motion-reduce:transition-none"
            style={{ bottom: `${clampedBadgeBottom}%` }}
          >
            <span className="h-px w-1.5 shrink-0 bg-foreground/60" />
            <span className="rounded-sm border border-border/80 bg-popover px-1.5 py-0.5 text-3xs leading-none font-medium whitespace-nowrap text-foreground shadow-xs tabular-nums">
              {gt`Ritmo ${{ pace: roundedPace }}%`}
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
}
