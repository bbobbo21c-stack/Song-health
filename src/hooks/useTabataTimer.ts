import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_TABATA_PRESETS, type TabataConfig, type TabataPreset } from "../types/workout";
import {
  playCountdownTick,
  playRestStartBeep,
  playTabataCompleteBeep,
  playWorkStartBeep,
  triggerVibration,
  unlockAudio,
} from "../utils/audio";

export type TabataPhase = "idle" | "prep" | "work" | "rest" | "done";

const PRESETS_STORAGE_KEY = "simplegym_tabata_presets_v1";

function loadCustomPresets(): TabataPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is TabataPreset =>
        Boolean(p && typeof p.id === "string" && typeof p.name === "string" && p.config)
    );
  } catch {
    return [];
  }
}

export interface TabataTimerController {
  config: TabataConfig;
  phase: TabataPhase;
  currentSet: number;
  phaseRemainingMs: number;
  phaseDurationMs: number;
  phaseProgress: number;
  totalRemainingSec: number;
  totalWorkoutSec: number;
  isRunning: boolean;
  presets: TabataPreset[];
  updateConfig: (patch: Partial<TabataConfig>) => void;
  applyPreset: (preset: TabataPreset) => void;
  saveCustomPreset: (name: string) => void;
  deleteCustomPreset: (id: string) => void;
  start: () => void;
  pause: () => void;
  toggle: () => void;
  reset: () => void;
  skipPhase: () => void;
}

export function useTabataTimer(): TabataTimerController {
  const [config, setConfig] = useState<TabataConfig>({
    prepSec: 5,
    workSec: 20,
    restSec: 10,
    sets: 8,
  });
  const [customPresets, setCustomPresets] = useState<TabataPreset[]>(() => loadCustomPresets());

  const [phase, setPhase] = useState<TabataPhase>("idle");
  const [currentSet, setCurrentSet] = useState(1);
  const [phaseRemainingMs, setPhaseRemainingMs] = useState(5000);
  const [phaseDurationMs, setPhaseDurationMs] = useState(5000);
  const [isRunning, setIsRunning] = useState(false);

  const phaseRef = useRef<TabataPhase>(phase);
  const setRef = useRef<number>(currentSet);
  const configRef = useRef<TabataConfig>(config);
  const endTimeRef = useRef<number | null>(null);
  const lastBeepSecRef = useRef<number | null>(null);

  phaseRef.current = phase;
  setRef.current = currentSet;
  configRef.current = config;

  const presets = useMemo(
    () => [...DEFAULT_TABATA_PRESETS, ...customPresets],
    [customPresets]
  );

  const totalWorkoutSec = useMemo(() => {
    const restCount = Math.max(0, config.sets - 1);
    return config.prepSec + config.workSec * config.sets + config.restSec * restCount;
  }, [config]);

  const enterPhase = useCallback((nextPhase: TabataPhase, nextSet: number, autoRun: boolean) => {
    const cfg = configRef.current;
    let durSec = 0;
    if (nextPhase === "prep") durSec = cfg.prepSec;
    else if (nextPhase === "work") durSec = cfg.workSec;
    else if (nextPhase === "rest") durSec = cfg.restSec;

    const durMs = durSec * 1000;
    phaseRef.current = nextPhase;
    setRef.current = nextSet;
    lastBeepSecRef.current = null;

    setPhase(nextPhase);
    setCurrentSet(nextSet);
    setPhaseDurationMs(Math.max(1000, durMs));
    setPhaseRemainingMs(durMs);

    if (nextPhase === "done" || nextPhase === "idle") {
      endTimeRef.current = null;
      setIsRunning(false);
    } else if (autoRun) {
      endTimeRef.current = Date.now() + durMs;
      setIsRunning(true);
    } else {
      endTimeRef.current = null;
      setIsRunning(false);
    }
  }, []);

  const advanceToNextPhase = useCallback(
    (autoRun: boolean) => {
      const currPhase = phaseRef.current;
      const currSet = setRef.current;
      const cfg = configRef.current;

      if (currPhase === "prep") {
        playWorkStartBeep();
        triggerVibration(200);
        enterPhase("work", 1, autoRun);
        return;
      }

      if (currPhase === "work") {
        if (currSet >= cfg.sets) {
          playTabataCompleteBeep();
          triggerVibration([250, 120, 250, 120, 450]);
          enterPhase("done", cfg.sets, false);
          return;
        }
        if (cfg.restSec > 0) {
          playRestStartBeep();
          triggerVibration([120, 80, 120]);
          enterPhase("rest", currSet, autoRun);
        } else {
          playWorkStartBeep();
          triggerVibration(200);
          enterPhase("work", currSet + 1, autoRun);
        }
        return;
      }

      if (currPhase === "rest") {
        playWorkStartBeep();
        triggerVibration(200);
        enterPhase("work", currSet + 1, autoRun);
      }
    },
    [enterPhase]
  );

  useEffect(() => {
    if (!isRunning) return;

    const timer = window.setInterval(() => {
      if (endTimeRef.current === null) return;
      const leftMs = Math.max(0, endTimeRef.current - Date.now());
      setPhaseRemainingMs(leftMs);

      const leftSecCeil = Math.ceil(leftMs / 1000);
      if (leftSecCeil >= 1 && leftSecCeil <= 3 && lastBeepSecRef.current !== leftSecCeil) {
        lastBeepSecRef.current = leftSecCeil;
        playCountdownTick();
      }

      if (leftMs <= 0) {
        advanceToNextPhase(true);
      }
    }, 60);

    return () => window.clearInterval(timer);
  }, [isRunning, advanceToNextPhase]);

  const updateConfig = useCallback((patch: Partial<TabataConfig>) => {
    setConfig((prev) => {
      const next: TabataConfig = {
        prepSec: Math.min(30, Math.max(0, patch.prepSec ?? prev.prepSec)),
        workSec: Math.min(180, Math.max(5, patch.workSec ?? prev.workSec)),
        restSec: Math.min(180, Math.max(0, patch.restSec ?? prev.restSec)),
        sets: Math.min(30, Math.max(1, patch.sets ?? prev.sets)),
      };
      if (phaseRef.current === "idle") {
        const firstDur = (next.prepSec > 0 ? next.prepSec : next.workSec) * 1000;
        setPhaseRemainingMs(firstDur);
        setPhaseDurationMs(Math.max(1000, firstDur));
      }
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    const cfg = configRef.current;
    const firstDur = (cfg.prepSec > 0 ? cfg.prepSec : cfg.workSec) * 1000;
    endTimeRef.current = null;
    lastBeepSecRef.current = null;
    phaseRef.current = "idle";
    setRef.current = 1;
    setIsRunning(false);
    setPhase("idle");
    setCurrentSet(1);
    setPhaseDurationMs(Math.max(1000, firstDur));
    setPhaseRemainingMs(firstDur);
  }, []);

  const start = useCallback(() => {
    unlockAudio();
    const cfg = configRef.current;
    if (phaseRef.current === "idle" || phaseRef.current === "done") {
      if (cfg.prepSec > 0) {
        enterPhase("prep", 1, true);
      } else {
        playWorkStartBeep();
        triggerVibration(200);
        enterPhase("work", 1, true);
      }
      return;
    }

    // Resume from pause
    endTimeRef.current = Date.now() + phaseRemainingMs;
    setIsRunning(true);
  }, [enterPhase, phaseRemainingMs]);

  const pause = useCallback(() => {
    if (endTimeRef.current !== null) {
      const left = Math.max(0, endTimeRef.current - Date.now());
      setPhaseRemainingMs(left);
    }
    endTimeRef.current = null;
    setIsRunning(false);
  }, []);

  const toggle = useCallback(() => {
    if (isRunning) {
      pause();
    } else {
      start();
    }
  }, [isRunning, pause, start]);

  const skipPhase = useCallback(() => {
    unlockAudio();
    if (phaseRef.current === "idle" || phaseRef.current === "done") return;
    advanceToNextPhase(isRunning);
  }, [advanceToNextPhase, isRunning]);

  const applyPreset = useCallback((preset: TabataPreset) => {
    unlockAudio();
    endTimeRef.current = null;
    lastBeepSecRef.current = null;
    configRef.current = preset.config;
    setConfig(preset.config);
    setIsRunning(false);
    phaseRef.current = "idle";
    setRef.current = 1;
    setPhase("idle");
    setCurrentSet(1);
    const firstDur = (preset.config.prepSec > 0 ? preset.config.prepSec : preset.config.workSec) * 1000;
    setPhaseDurationMs(Math.max(1000, firstDur));
    setPhaseRemainingMs(firstDur);
  }, []);

  const saveCustomPreset = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const newPreset: TabataPreset = {
        id: `custom-${Date.now()}`,
        name: trimmed,
        config: { ...configRef.current },
      };
      setCustomPresets((prev) => {
        const next = [newPreset, ...prev].slice(0, 10);
        try {
          localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    []
  );

  const deleteCustomPreset = useCallback((id: string) => {
    setCustomPresets((prev) => {
      const next = prev.filter((p) => p.id !== id);
      try {
        localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const totalRemainingSec = useMemo(() => {
    if (phase === "idle") return totalWorkoutSec;
    if (phase === "done") return 0;

    const currentSec = Math.ceil(phaseRemainingMs / 1000);
    if (phase === "prep") {
      const restCount = Math.max(0, config.sets - 1);
      return currentSec + config.workSec * config.sets + config.restSec * restCount;
    }
    if (phase === "work") {
      const remainingFullSets = Math.max(0, config.sets - currentSet);
      return currentSec + remainingFullSets * (config.workSec + config.restSec);
    }
    // rest
    const remainingSetsAfterRest = Math.max(0, config.sets - currentSet);
    const remainingRestsAfterThis = Math.max(0, remainingSetsAfterRest - 1);
    return currentSec + remainingSetsAfterRest * config.workSec + remainingRestsAfterThis * config.restSec;
  }, [config, currentSet, phase, phaseRemainingMs, totalWorkoutSec]);

  const phaseProgress = useMemo(() => {
    if (phase === "idle") return 1;
    if (phase === "done") return 0;
    return Math.min(1, Math.max(0, phaseRemainingMs / Math.max(1000, phaseDurationMs)));
  }, [phase, phaseDurationMs, phaseRemainingMs]);

  return {
    config,
    phase,
    currentSet,
    phaseRemainingMs,
    phaseDurationMs,
    phaseProgress,
    totalRemainingSec,
    totalWorkoutSec,
    isRunning,
    presets,
    updateConfig,
    applyPreset,
    saveCustomPreset,
    deleteCustomPreset,
    start,
    pause,
    toggle,
    reset,
    skipPhase,
  };
}
