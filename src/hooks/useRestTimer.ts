import { useCallback, useEffect, useRef, useState } from "react";
import { playRestCompleteBeep, triggerVibration, unlockAudio } from "../utils/audio";

export interface RestTimerState {
  durationSec: number;
  remainingMs: number;
  isRunning: boolean;
  justFinished: boolean;
  progress: number;
  selectDuration: (sec: number) => void;
  start: () => void;
  pause: () => void;
  toggle: () => void;
  reset: () => void;
  addSeconds: (deltaSec: number) => void;
}

export function useRestTimer(initialDurationSec = 90): RestTimerState {
  const [durationSec, setDurationSec] = useState(initialDurationSec);
  const [remainingMs, setRemainingMs] = useState(initialDurationSec * 1000);
  const [isRunning, setIsRunning] = useState(false);
  const [justFinished, setJustFinished] = useState(false);

  const endTimeRef = useRef<number | null>(null);
  const flashTimeoutRef = useRef<number | null>(null);

  const triggerFinishFeedback = useCallback(() => {
    playRestCompleteBeep();
    triggerVibration([300, 150, 300, 150, 500]);
    setJustFinished(true);
    if (flashTimeoutRef.current) {
      window.clearTimeout(flashTimeoutRef.current);
    }
    flashTimeoutRef.current = window.setTimeout(() => {
      setJustFinished(false);
    }, 1700);
  }, []);

  useEffect(() => {
    if (!isRunning) return;

    const interval = window.setInterval(() => {
      if (endTimeRef.current === null) return;
      const left = Math.max(0, endTimeRef.current - Date.now());
      setRemainingMs(left);

      if (left <= 0) {
        endTimeRef.current = null;
        setIsRunning(false);
        setRemainingMs(0);
        triggerFinishFeedback();
      }
    }, 80);

    return () => window.clearInterval(interval);
  }, [isRunning, triggerFinishFeedback]);

  useEffect(() => {
    return () => {
      if (flashTimeoutRef.current) {
        window.clearTimeout(flashTimeoutRef.current);
      }
    };
  }, []);

  const selectDuration = useCallback((sec: number) => {
    unlockAudio();
    endTimeRef.current = null;
    setIsRunning(false);
    setJustFinished(false);
    setDurationSec(sec);
    setRemainingMs(sec * 1000);
  }, []);

  const start = useCallback(() => {
    unlockAudio();
    setJustFinished(false);
    const startFromMs = remainingMs <= 0 ? durationSec * 1000 : remainingMs;
    if (remainingMs <= 0) {
      setRemainingMs(startFromMs);
    }
    endTimeRef.current = Date.now() + startFromMs;
    setIsRunning(true);
  }, [durationSec, remainingMs]);

  const pause = useCallback(() => {
    if (endTimeRef.current !== null) {
      const left = Math.max(0, endTimeRef.current - Date.now());
      setRemainingMs(left);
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

  const reset = useCallback(() => {
    endTimeRef.current = null;
    setIsRunning(false);
    setJustFinished(false);
    setRemainingMs(durationSec * 1000);
  }, [durationSec]);

  const addSeconds = useCallback(
    (deltaSec: number) => {
      unlockAudio();
      const deltaMs = deltaSec * 1000;
      setJustFinished(false);
      if (isRunning && endTimeRef.current !== null) {
        endTimeRef.current += deltaMs;
        const left = Math.max(0, endTimeRef.current - Date.now());
        setRemainingMs(left);
        if (left > durationSec * 1000) {
          setDurationSec(Math.ceil(left / 1000));
        }
      } else {
        const nextMs = Math.max(0, remainingMs + deltaMs);
        setRemainingMs(nextMs);
        if (nextMs > durationSec * 1000) {
          setDurationSec(Math.ceil(nextMs / 1000));
        }
      }
    },
    [durationSec, isRunning, remainingMs]
  );

  const totalMs = Math.max(1000, durationSec * 1000);
  const progress = Math.min(1, Math.max(0, remainingMs / totalMs));

  return {
    durationSec,
    remainingMs,
    isRunning,
    justFinished,
    progress,
    selectDuration,
    start,
    pause,
    toggle,
    reset,
    addSeconds,
  };
}
