import { describe, expect, it } from "vite-plus/test";

import {
  buildTankSnapshot,
  computeExpectedRemainingPercent,
  dailyBaselinePercent,
  evaluateTankStatus,
  formatCountdownPtBr,
  liveReadingFromWindows,
  miniCyclePercent,
  resolveMiniTankReading,
} from "./calculations";
import { TANK_PROVIDER_BY_ID } from "./types";

const NOW = Date.parse("2026-12-15T12:00:00.000Z");
const EMPTY_SPEND = { costUsd: 0, totalTokens: 0, sessions: 0, hasRecords: false };

describe("usage-tanks calculations", () => {
  it("computes weekly (~14.29%/dia) and monthly (~3.33%/dia) daily baselines", () => {
    expect(dailyBaselinePercent("weekly")).toBeCloseTo(14.2857, 3);
    expect(dailyBaselinePercent("monthly")).toBeCloseTo(3.3333, 3);
  });

  it("maps remaining percent directly from 100% full to 0% empty", () => {
    const full = liveReadingFromWindows(
      "claude",
      [{ id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 0 }],
      "Max",
      null,
    );
    const empty = liveReadingFromWindows(
      "claude",
      [{ id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 100 }],
      "Max",
      null,
    );
    expect(full?.remainingPercent).toBe(100);
    expect(empty?.remainingPercent).toBe(0);
  });

  it("flags 'Dinheiro na mesa' when remaining quota exceeds proportional cycle remainder", () => {
    const resetsIn3Days = new Date(NOW + 3 * 24 * 60 * 60 * 1000).toISOString();
    const expected = computeExpectedRemainingPercent(resetsIn3Days, 7 * 24 * 60 * 60 * 1000, NOW);
    expect(expected).toBeCloseTo(42.9, 1);

    const evaluation = evaluateTankStatus({
      remainingPercent: 78,
      expectedRemainingPercent: expected,
      shortWindowRemainingPercent: 90,
    });
    expect(evaluation.status).toBe("money_on_table");
    expect(evaluation.label).toBe("Dinheiro na mesa");
  });

  it("flags 'Pede atenção' when tank is low (<= 15%) or short window is near limit", () => {
    const lowTank = evaluateTankStatus({
      remainingPercent: 12,
      expectedRemainingPercent: 5,
      shortWindowRemainingPercent: 80,
    });
    expect(lowTank.status).toBe("needs_attention");
    expect(lowTank.label).toBe("Pede atenção");

    const shortWindowTight = evaluateTankStatus({
      remainingPercent: 72,
      expectedRemainingPercent: 40,
      shortWindowRemainingPercent: 10,
    });
    expect(shortWindowTight.status).toBe("needs_attention");
    expect(shortWindowTight.label).toBe("Pede atenção");
  });

  it("flags weekly quota exhausted even when the short session window still has balance", () => {
    const weeklyReset = new Date(NOW + 2 * 24 * 60 * 60 * 1000).toISOString();
    const sessionReset = new Date(NOW + 2 * 60 * 60 * 1000).toISOString();
    const snapshot = buildTankSnapshot({
      provider: TANK_PROVIDER_BY_ID.antigravity,
      live: liveReadingFromWindows(
        "antigravity",
        [
          {
            id: "gemini-5h",
            kind: "session",
            label: "Gemini · 5-hour",
            usedPercent: 0,
            resetsAt: sessionReset,
          },
          {
            id: "gemini-weekly",
            kind: "weekly",
            label: "Gemini · Weekly",
            usedPercent: 100,
            resetsAt: weeklyReset,
          },
        ],
        "Google AI Pro",
        null,
      ),
      readerNotice: null,
      manual: null,
      todaySpend: EMPTY_SPEND,
      nowMs: NOW,
    });

    expect(snapshot.remainingPercent).toBe(0);
    expect(snapshot.shortWindow?.remainingPercent).toBe(100);
    expect(snapshot.cycleExhausted).toBe(true);
    expect(snapshot.status).toBe("quota_exhausted");
    expect(snapshot.statusLabel).toBe("Cota semanal esgotada");
    expect(snapshot.statusReason).toContain("janela curta ainda tem saldo");
    expect(resolveMiniTankReading(snapshot)).toEqual({
      mode: "cycle_blocked",
      remainingPercent: 0,
      resetsAt: weeklyReset,
      isCritical: true,
    });
  });

  it("prefers Antigravity Gemini weekly window as primary and tracks 5h session window", () => {
    const reading = liveReadingFromWindows(
      "antigravity",
      [
        {
          id: "3p-weekly",
          kind: "weekly",
          label: "Claude/GPT · Weekly",
          usedPercent: 80,
          windowDurationMins: 7 * 24 * 60,
        },
        {
          id: "gemini-5h",
          kind: "session",
          label: "Gemini · 5-hour",
          usedPercent: 15,
          windowDurationMins: 5 * 60,
        },
        {
          id: "gemini-weekly",
          kind: "weekly",
          label: "Gemini · Weekly",
          usedPercent: 25,
          windowDurationMins: 7 * 24 * 60,
          resetsAt: new Date(NOW + 2 * 24 * 60 * 60 * 1000).toISOString(),
        },
      ],
      "Google AI Pro",
      null,
    );

    expect(reading?.remainingPercent).toBe(75);
    expect(reading?.shortWindow?.remainingPercent).toBe(85);
    expect(reading?.cycleKind).toBe("weekly");
  });

  it("ignores Antigravity Claude/GPT (3p) windows when Gemini windows exist", () => {
    const geminiWeeklyReset = new Date(NOW + 4 * 24 * 60 * 60 * 1000).toISOString();
    const reading = liveReadingFromWindows(
      "antigravity",
      [
        {
          id: "gemini-5h",
          kind: "session",
          label: "Gemini Models · 5-hour",
          usedPercent: 0,
          windowDurationMins: 5 * 60,
        },
        {
          id: "gemini-weekly",
          kind: "weekly",
          label: "Gemini Models · Weekly",
          usedPercent: 100,
          windowDurationMins: 7 * 24 * 60,
          resetsAt: geminiWeeklyReset,
        },
        {
          id: "3p-5h",
          kind: "session",
          label: "Claude and GPT models · 5-hour",
          usedPercent: 90,
          windowDurationMins: 5 * 60,
        },
        {
          id: "3p-weekly",
          kind: "weekly",
          label: "Claude and GPT models · Weekly",
          usedPercent: 10,
          windowDurationMins: 7 * 24 * 60,
        },
      ],
      "Google AI Pro",
      null,
    );

    expect(reading?.remainingPercent).toBe(0);
    expect(reading?.cycleKind).toBe("weekly");
    expect(reading?.resetsAt).toBe(geminiWeeklyReset);
    expect(reading?.windowLabel).toBe("Gemini Models · Weekly");
    expect(reading?.shortWindow?.remainingPercent).toBe(100);
    expect(reading?.shortWindow?.label).toBe("Gemini Models · 5-hour");
  });

  it("treats Antigravity as unconfigured when only Claude/GPT (3p) windows are reported", () => {
    const reading = liveReadingFromWindows(
      "antigravity",
      [
        {
          id: "3p-5h",
          kind: "session",
          label: "Claude and GPT models · 5-hour",
          usedPercent: 10,
        },
        {
          id: "3p-weekly",
          kind: "weekly",
          label: "Claude and GPT models · Weekly",
          usedPercent: 20,
        },
      ],
      "Google AI Pro",
      null,
    );

    expect(reading).toBeNull();
  });

  it("does not borrow a Claude/GPT session window when Gemini only reports weekly", () => {
    const reading = liveReadingFromWindows(
      "antigravity",
      [
        {
          id: "gemini-weekly",
          kind: "weekly",
          label: "Gemini Models · Weekly",
          usedPercent: 40,
        },
        {
          id: "3p-5h",
          kind: "session",
          label: "Claude and GPT models · 5-hour",
          usedPercent: 95,
        },
      ],
      "Google AI Pro",
      null,
    );

    expect(reading?.remainingPercent).toBe(60);
    expect(reading?.shortWindow).toBeNull();
  });

  it("prefers the weekly window over monthly and keeps the session as short window", () => {
    const reading = liveReadingFromWindows(
      "codex",
      [
        {
          id: "rolling",
          kind: "session",
          label: "Session",
          usedPercent: 10,
          windowDurationMins: 5 * 60,
        },
        {
          id: "weekly",
          kind: "weekly",
          label: "Weekly",
          usedPercent: 40,
          windowDurationMins: 7 * 24 * 60,
          resetsAt: new Date(NOW + 3 * 24 * 60 * 60 * 1000).toISOString(),
        },
        {
          id: "monthly",
          kind: "monthly",
          label: "Monthly",
          usedPercent: 20,
          resetsAt: new Date(NOW + 20 * 24 * 60 * 60 * 1000).toISOString(),
        },
      ],
      null,
      null,
    );

    expect(reading?.remainingPercent).toBe(60);
    expect(reading?.cycleKind).toBe("weekly");
    expect(reading?.shortWindow?.remainingPercent).toBe(90);
  });

  it("uses manual override as fallback and persists monthly pace", () => {
    const resetsIn15Days = new Date(NOW + 15 * 24 * 60 * 60 * 1000).toISOString();
    const snapshot = buildTankSnapshot({
      provider: TANK_PROVIDER_BY_ID.codex,
      live: null,
      readerNotice: "Sem leitor automático",
      manual: {
        remainingPercent: 82,
        cycleKind: "monthly",
        resetsAt: resetsIn15Days,
        updatedAt: new Date(NOW).toISOString(),
      },
      todaySpend: EMPTY_SPEND,
      nowMs: NOW,
    });

    expect(snapshot.source).toBe("manual");
    expect(snapshot.remainingPercent).toBe(82);
    expect(snapshot.dailyBaselinePercent).toBeCloseTo(3.33, 2);
    expect(snapshot.expectedRemainingPercent).toBeCloseTo(50, 0);
    expect(snapshot.status).toBe("money_on_table");
    expect(formatCountdownPtBr(resetsIn15Days, NOW)).toBe("em 15d 0h");
  });

  it("reports unconfigured when neither live data nor manual override exists", () => {
    const snapshot = buildTankSnapshot({
      provider: TANK_PROVIDER_BY_ID.codex,
      live: null,
      readerNotice: null,
      manual: null,
      todaySpend: EMPTY_SPEND,
      nowMs: NOW,
    });
    expect(snapshot.source).toBe("none");
    expect(snapshot.remainingPercent).toBeNull();
    expect(snapshot.status).toBe("unconfigured");
    expect(resolveMiniTankReading(snapshot)).toEqual({
      mode: "unconfigured",
      remainingPercent: null,
      resetsAt: null,
      isCritical: false,
    });
  });

  it("prioritizes session window in mini-card and falls back to cycle when absent", () => {
    const sessionReset = new Date(NOW + 2 * 60 * 60 * 1000).toISOString();
    const weeklyReset = new Date(NOW + 3 * 24 * 60 * 60 * 1000).toISOString();

    const withSession = buildTankSnapshot({
      provider: TANK_PROVIDER_BY_ID.antigravity,
      live: liveReadingFromWindows(
        "antigravity",
        [
          {
            id: "gemini-5h",
            kind: "session",
            label: "Session",
            usedPercent: 2,
            resetsAt: sessionReset,
          },
          {
            id: "gemini-weekly",
            kind: "weekly",
            label: "Weekly",
            usedPercent: 85,
            resetsAt: weeklyReset,
          },
        ],
        "Google AI Pro",
        null,
      ),
      readerNotice: null,
      manual: null,
      todaySpend: EMPTY_SPEND,
      nowMs: NOW,
    });

    expect(resolveMiniTankReading(withSession)).toEqual({
      mode: "session",
      remainingPercent: 98,
      resetsAt: sessionReset,
      isCritical: false,
    });

    const criticalSession = buildTankSnapshot({
      provider: TANK_PROVIDER_BY_ID.claude,
      live: liveReadingFromWindows(
        "claude",
        [
          {
            id: "five_hour",
            kind: "session",
            label: "Session",
            usedPercent: 85,
            resetsAt: sessionReset,
          },
          {
            id: "seven_day",
            kind: "weekly",
            label: "Weekly",
            usedPercent: 20,
            resetsAt: weeklyReset,
          },
        ],
        "Max",
        null,
      ),
      readerNotice: null,
      manual: null,
      todaySpend: EMPTY_SPEND,
      nowMs: NOW,
    });

    expect(resolveMiniTankReading(criticalSession)).toEqual({
      mode: "session",
      remainingPercent: 15,
      resetsAt: sessionReset,
      isCritical: true,
    });

    const cycleFallback = buildTankSnapshot({
      provider: TANK_PROVIDER_BY_ID.codex,
      live: null,
      readerNotice: null,
      manual: {
        remainingPercent: 72,
        cycleKind: "monthly",
        resetsAt: weeklyReset,
        updatedAt: new Date(NOW).toISOString(),
      },
      todaySpend: EMPTY_SPEND,
      nowMs: NOW,
    });

    expect(resolveMiniTankReading(cycleFallback)).toEqual({
      mode: "cycle_fallback",
      remainingPercent: 72,
      resetsAt: weeklyReset,
      isCritical: false,
    });

    const cycleBlocked = buildTankSnapshot({
      provider: TANK_PROVIDER_BY_ID.claude,
      live: liveReadingFromWindows(
        "claude",
        [
          {
            id: "five_hour",
            kind: "session",
            label: "Session",
            usedPercent: 0,
            resetsAt: sessionReset,
          },
          {
            id: "seven_day",
            kind: "weekly",
            label: "Weekly",
            usedPercent: 100,
            resetsAt: weeklyReset,
          },
        ],
        "Max",
        null,
      ),
      readerNotice: null,
      manual: null,
      todaySpend: EMPTY_SPEND,
      nowMs: NOW,
    });

    expect(resolveMiniTankReading(cycleBlocked)).toEqual({
      mode: "cycle_blocked",
      remainingPercent: 0,
      resetsAt: weeklyReset,
      isCritical: true,
    });
  });

  describe("low cycles and renewed windows", () => {
    const at = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();
    const tank = (input: {
      readonly week: number;
      readonly weekReset?: number;
      readonly session: number;
      readonly sessionReset?: number;
      readonly model?: number;
      readonly manual?: Parameters<typeof buildTankSnapshot>[0]["manual"];
    }) =>
      buildTankSnapshot({
        provider: TANK_PROVIDER_BY_ID.claude,
        live: liveReadingFromWindows(
          "claude",
          [
            {
              id: "five_hour",
              kind: "session",
              label: "Session",
              usedPercent: 100 - input.session,
              resetsAt: at(input.sessionReset ?? 2),
            },
            {
              id: "seven_day",
              kind: "weekly",
              label: "Weekly",
              usedPercent: 100 - input.week,
              resetsAt: at(input.weekReset ?? 72),
            },
            ...(input.model === undefined
              ? []
              : [
                  {
                    id: "seven_day_opus",
                    kind: "weekly" as const,
                    label: "Opus",
                    usedPercent: 100 - input.model,
                    resetsAt: at(72),
                  },
                ]),
          ],
          "Max",
          null,
        ),
        readerNotice: null,
        manual: input.manual ?? null,
        todaySpend: EMPTY_SPEND,
        nowMs: NOW,
      });

    it("exposes a low week while the session is healthy", () => {
      const low = tank({ week: 4, session: 77 });
      expect(resolveMiniTankReading(low).remainingPercent).toBe(77);
      expect(miniCyclePercent(low)).toBe(4);
    });

    it("keeps model-specific weeks apart from the main cycle", () => {
      const withModel = tank({ week: 58, session: 77, model: 0 });
      expect(withModel).toMatchObject({ remainingPercent: 58, cycleExhausted: false });
      expect(withModel.modelWindows).toMatchObject([{ label: "Opus", remainingPercent: 0 }]);
    });

    it("drops percentages from a window that already renewed", () => {
      const session = resolveMiniTankReading(tank({ week: 50, session: 5, sessionReset: -1 }));
      expect(session).toMatchObject({ mode: "session", remainingPercent: null, isCritical: false });

      const week = tank({ week: 0, weekReset: -1, session: 80 });
      expect(week).toMatchObject({
        remainingPercent: null,
        cycleExhausted: false,
        statusLabel: "Aguardando leitura",
      });
      expect(resolveMiniTankReading(week).remainingPercent).toBe(80);
    });

    it("expires a manual reading when its cycle renews", () => {
      const manual = { remainingPercent: 12, cycleKind: "weekly" as const, updatedAt: at(-90) };
      expect(
        tank({ week: 90, session: 80, manual: { ...manual, resetsAt: at(-48) } }),
      ).toMatchObject({ source: "live", remainingPercent: 90, manualOverride: null });
      expect(
        tank({ week: 90, session: 80, manual: { ...manual, resetsAt: at(48) } }),
      ).toMatchObject({ source: "manual", remainingPercent: 12 });
    });

    it("needs 10 points of surplus to flag unused quota", () => {
      const status = (remainingPercent: number) =>
        evaluateTankStatus({
          remainingPercent,
          expectedRemainingPercent: 50,
          shortWindowRemainingPercent: null,
        }).status;
      expect(status(59)).toBe("balanced");
      expect(status(60)).toBe("money_on_table");
    });
  });
});
