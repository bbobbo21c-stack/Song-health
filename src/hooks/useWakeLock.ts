import { useEffect, useRef } from "react";

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

/**
 * Keeps the device screen awake while `active` is true using the Screen Wake Lock API.
 * Silently ignored on browsers/devices that do not support it.
 */
export function useWakeLock(active: boolean): void {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    let cancelled = false;

    const acquire = async () => {
      if (!active || cancelled) return;
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
        };
        if (!nav.wakeLock || typeof nav.wakeLock.request !== "function") return;
        if (sentinelRef.current && !sentinelRef.current.released) return;
        const sentinel = await nav.wakeLock.request("screen");
        if (cancelled) {
          sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
      } catch {
        // Silently ignore unsupported or denied wake lock
      }
    };

    const release = async () => {
      try {
        if (sentinelRef.current && !sentinelRef.current.released) {
          await sentinelRef.current.release();
        }
      } catch {
        // Ignore release errors
      } finally {
        sentinelRef.current = null;
      }
    };

    if (active) {
      acquire();
    } else {
      release();
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && active) {
        acquire();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      release();
    };
  }, [active]);
}
