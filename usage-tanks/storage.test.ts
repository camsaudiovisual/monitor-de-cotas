import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  _resetTankStorageCacheForTests,
  clearManualQuotaOverride,
  readManualQuotaOverrides,
  readSelectedTankProvider,
  saveManualQuotaOverride,
  setSelectedTankProvider,
} from "./storage";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key) => store.get(key) ?? null,
    key: (index) => [...store.keys()][index] ?? null,
    removeItem: (key) => {
      store.delete(key);
    },
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe("usage-tanks storage", () => {
  beforeEach(() => {
    vi.stubGlobal("window", {
      localStorage: createMemoryStorage(),
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    _resetTankStorageCacheForTests();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    _resetTankStorageCacheForTests();
  });

  it("persists and clears manual quota overrides in localStorage", () => {
    saveManualQuotaOverride("codex", {
      remainingPercent: 64,
      cycleKind: "monthly",
      resetsAt: "2027-01-01T00:00:00.000Z",
    });

    _resetTankStorageCacheForTests();
    const loaded = readManualQuotaOverrides();
    expect(loaded.codex?.remainingPercent).toBe(64);
    expect(loaded.codex?.cycleKind).toBe("monthly");
    expect(loaded.codex?.resetsAt).toBe("2027-01-01T00:00:00.000Z");

    clearManualQuotaOverride("codex");
    _resetTankStorageCacheForTests();
    expect(readManualQuotaOverrides().codex).toBeUndefined();
  });

  it("clamps invalid manual percentages into 0..100", () => {
    saveManualQuotaOverride("claude", {
      remainingPercent: 145,
      cycleKind: "weekly",
      resetsAt: null,
    });
    expect(readManualQuotaOverrides().claude?.remainingPercent).toBe(100);

    saveManualQuotaOverride("claude", {
      remainingPercent: -12,
      cycleKind: "weekly",
      resetsAt: null,
    });
    expect(readManualQuotaOverrides().claude?.remainingPercent).toBe(0);
  });

  it("persists selected tank provider", () => {
    expect(readSelectedTankProvider()).toBe("claude");
    setSelectedTankProvider("antigravity");
    _resetTankStorageCacheForTests();
    expect(readSelectedTankProvider()).toBe("antigravity");
  });

  it("ignores saved data from a removed provider", () => {
    window.localStorage.setItem("t3code:usage-tanks:selected-provider:v1", "opencode");
    window.localStorage.setItem(
      "t3code:usage-tanks:manual-overrides:v1",
      JSON.stringify({ opencode: { remainingPercent: 75, cycleKind: "weekly" } }),
    );
    expect(readSelectedTankProvider()).toBe("claude");
    expect(readManualQuotaOverrides()).toEqual({});
  });
});
