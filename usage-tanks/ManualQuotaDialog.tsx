import { T, useGT } from "gt-react";
import { useState } from "react";

import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { clampPercent } from "./calculations";
import { clearManualQuotaOverride, saveManualQuotaOverride } from "./storage";
import type { TankCycleKind, TankSnapshot } from "./types";

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDatetimeLocalValue(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function presetDateIso(preset: "7d" | "monday" | "30d" | "monthEnd"): string {
  const now = new Date();
  if (preset === "7d") {
    return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  }
  if (preset === "30d") {
    return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  }
  if (preset === "monday") {
    const next = new Date(now);
    const daysUntilMonday = (8 - next.getDay()) % 7 || 7;
    next.setDate(next.getDate() + daysUntilMonday);
    next.setHours(0, 0, 0, 0);
    return next.toISOString();
  }
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);
  return end.toISOString();
}

function ManualQuotaDialogForm({
  snapshot,
  onClose,
}: {
  readonly snapshot: TankSnapshot;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const initialRemaining =
    snapshot.manualOverride?.remainingPercent ?? snapshot.remainingPercent ?? 100;
  const initialCycle: Exclude<TankCycleKind, "session"> =
    snapshot.manualOverride?.cycleKind ??
    (snapshot.cycleKind === "monthly" ? "monthly" : snapshot.provider.defaultCycle);
  const initialResetsAt = toDatetimeLocalValue(
    snapshot.manualOverride?.resetsAt ?? snapshot.resetsAt,
  );
  const initialShortRemaining =
    snapshot.manualOverride?.shortWindowRemainingPercent !== undefined &&
    snapshot.manualOverride?.shortWindowRemainingPercent !== null
      ? String(Math.round(snapshot.manualOverride.shortWindowRemainingPercent))
      : "";
  const initialShortResetsAt = toDatetimeLocalValue(
    snapshot.manualOverride?.shortWindowResetsAt ?? null,
  );

  const [remainingText, setRemainingText] = useState(() => String(Math.round(initialRemaining)));
  const [cycleKind, setCycleKind] = useState<Exclude<TankCycleKind, "session">>(initialCycle);
  const [resetsAtLocal, setResetsAtLocal] = useState(initialResetsAt);
  const [shortRemainingText, setShortRemainingText] = useState(initialShortRemaining);
  const [shortResetsAtLocal, setShortResetsAtLocal] = useState(initialShortResetsAt);
  const [error, setError] = useState<string | null>(null);

  const hasShortRemaining = shortRemainingText.trim() !== "";
  const presets = [
    ["monday", gt`Próx. segunda`],
    ["7d", gt`+7 dias`],
    ["monthEnd", gt`Dia 1º do mês`],
    ["30d", gt`+30 dias`],
  ] as const;

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedRemaining = remainingText.trim();
    const parsedRemaining = Number(trimmedRemaining.replace(",", "."));
    if (
      trimmedRemaining === "" ||
      !Number.isFinite(parsedRemaining) ||
      parsedRemaining < 0 ||
      parsedRemaining > 100
    ) {
      setError(gt`Informe um percentual restante entre 0 e 100.`);
      return;
    }

    let parsedShort: number | null = null;
    if (hasShortRemaining) {
      const candidate = Number(shortRemainingText.trim().replace(",", "."));
      if (!Number.isFinite(candidate) || candidate < 0 || candidate > 100) {
        setError(gt`A janela curta deve ficar entre 0% e 100% (ou vazia).`);
        return;
      }
      parsedShort = clampPercent(candidate);
    }

    saveManualQuotaOverride(snapshot.provider.id, {
      remainingPercent: clampPercent(parsedRemaining),
      cycleKind,
      resetsAt: fromDatetimeLocalValue(resetsAtLocal),
      shortWindowRemainingPercent: parsedShort,
      shortWindowResetsAt: parsedShort !== null ? fromDatetimeLocalValue(shortResetsAtLocal) : null,
    });
    onClose();
  };

  const handleRestoreAutomatic = () => {
    clearManualQuotaOverride(snapshot.provider.id);
    onClose();
  };

  return (
    <form onSubmit={handleSave} className="contents">
      <DialogHeader>
        <DialogTitle>
          <span className="flex items-center gap-2 text-base">
            <ProviderInstanceIcon
              driverKind={snapshot.provider.driverKind}
              displayName={snapshot.provider.name}
              className="size-5"
              iconClassName="size-4"
              indicatorBackground="var(--popover)"
            />
            <span>{gt`Ajustar leitura · ${{ provider: snapshot.provider.name }}`}</span>
          </span>
        </DialogTitle>
        <DialogDescription>
          <T>
            Calibre manualmente o saldo restante e a renovação. Os valores ficam salvos localmente
            neste dispositivo como referência local.
          </T>
        </DialogDescription>
      </DialogHeader>

      <DialogPanel>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="tank-remaining-percent">
            <T>Saldo restante (0% vazio, 100% cheio)</T>
          </Label>
          <div className="flex items-center gap-2">
            <Input
              id="tank-remaining-percent"
              type="number"
              min={0}
              max={100}
              step={1}
              font="mono"
              value={remainingText}
              onChange={(event) => {
                setRemainingText(event.target.value);
                setError(null);
              }}
              required
            />
            <span aria-hidden className="shrink-0 text-xs text-muted-foreground tabular-nums">
              %
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span id="tank-cycle-label" className="text-sm font-medium text-foreground">
            <T>Tipo de ciclo (define a cota-base diária)</T>
          </span>
          <ToggleGroup
            aria-labelledby="tank-cycle-label"
            variant="segmented"
            className="w-full"
            value={[cycleKind]}
            onValueChange={(next) => {
              const value = next[0];
              if (value === "weekly" || value === "monthly") setCycleKind(value);
            }}
          >
            <Toggle value="weekly" className="flex-1">
              <span className="tabular-nums">
                <T>Semanal · 14,29%/dia</T>
              </span>
            </Toggle>
            <Toggle value="monthly" className="flex-1">
              <span className="tabular-nums">
                <T>Mensal · 3,33%/dia</T>
              </span>
            </Toggle>
          </ToggleGroup>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="tank-resets-at">
            <T>Próxima renovação</T>
          </Label>
          <Input
            id="tank-resets-at"
            type="datetime-local"
            font="mono"
            value={resetsAtLocal}
            onChange={(event) => setResetsAtLocal(event.target.value)}
          />
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {presets.map(([preset, label]) => (
              <Button
                key={preset}
                type="button"
                size="xs"
                variant="outline"
                onClick={() => setResetsAtLocal(toDatetimeLocalValue(presetDateIso(preset)))}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 rounded-lg border border-border/60 bg-muted/25 p-3">
          <span className="text-xs font-medium text-foreground">
            <T>Janela curta (opcional)</T>
          </span>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="tank-short-percent">
                <span className="text-xs font-normal text-muted-foreground">
                  <T>Restante da janela (%)</T>
                </span>
              </Label>
              <Input
                id="tank-short-percent"
                type="number"
                size="compact"
                min={0}
                max={100}
                step={1}
                font="mono"
                placeholder={gt`Ex.: 80`}
                value={shortRemainingText}
                onChange={(event) => {
                  setShortRemainingText(event.target.value);
                  setError(null);
                }}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="tank-short-resets">
                <span className="text-xs font-normal text-muted-foreground">
                  <T>Renova em</T>
                </span>
              </Label>
              <Input
                id="tank-short-resets"
                type="datetime-local"
                size="compact"
                font="mono"
                disabled={!hasShortRemaining}
                value={shortResetsAtLocal}
                onChange={(event) => setShortResetsAtLocal(event.target.value)}
              />
            </div>
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-xs text-error-foreground">
            {error}
          </p>
        ) : null}
      </DialogPanel>

      <DialogFooter className="items-center sm:justify-between">
        <div>
          {snapshot.manualOverride ? (
            <Button type="button" variant="ghost-muted" size="sm" onClick={handleRestoreAutomatic}>
              {snapshot.hasLiveReader ? gt`Restaurar automático` : gt`Limpar leitura manual`}
            </Button>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <DialogClose render={<Button type="button" variant="ghost" size="sm" />}>
            <T>Cancelar</T>
          </DialogClose>
          <Button type="submit" size="sm">
            <T>Salvar leitura</T>
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}

export function ManualQuotaDialog({
  open,
  onOpenChange,
  snapshot,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly snapshot: TankSnapshot;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="max-w-md">
        {open ? (
          <ManualQuotaDialogForm
            key={`${snapshot.provider.id}:${snapshot.manualOverride?.updatedAt ?? "live"}`}
            snapshot={snapshot}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogPopup>
    </Dialog>
  );
}
