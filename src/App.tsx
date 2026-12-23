import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BrainCircuit,
  Dumbbell,
  Flame,
  History,
  Moon,
  Settings,
  Sun,
} from "lucide-react";
import { AiAnalysisTab } from "./components/AiAnalysisTab";
import { EditWorkoutModal } from "./components/EditWorkoutModal";
import { HistoryTab } from "./components/HistoryTab";
import { HomeTab } from "./components/HomeTab";
import { SettingsModal } from "./components/SettingsModal";
import { TabataTab } from "./components/TabataTab";
import { useRestTimer } from "./hooks/useRestTimer";
import { useTabataTimer } from "./hooks/useTabataTimer";
import { useWakeLock } from "./hooks/useWakeLock";
import {
  deleteWorkoutLog,
  fetchWorkoutLogs,
  insertWorkoutLog,
  subscribeToWorkoutLogs,
  updateWorkoutLog,
} from "./services/workoutStore";
import type { NewWorkoutInput, TabId, WorkoutLog } from "./types/workout";

const THEME_STORAGE_KEY = "simplegym_theme_v1";

function getInitialDarkTheme(): boolean {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light") return false;
    if (saved === "dark") return true;
  } catch {
    // Ignore storage read errors
  }
  return true; // Default: sleek Dark Gym mode
}

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "home", label: "홈", icon: Dumbbell },
  { id: "tabata", label: "타바타", icon: Flame },
  { id: "ai", label: "AI 분석", icon: BrainCircuit },
  { id: "history", label: "기록", icon: History },
];

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(getInitialDarkTheme);
  const [activeTab, setActiveTab] = useState<TabId>("home");
  const [logs, setLogs] = useState<WorkoutLog[]>([]);
  const [storageMode, setStorageMode] = useState<"supabase" | "local">("local");
  const [loadingLogs, setLoadingLogs] = useState<boolean>(true);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [editingWorkout, setEditingWorkout] = useState<WorkoutLog | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Persistent timer engines lifted to App so timers keep running across tab switches
  const restTimer = useRestTimer(90);
  const tabata = useTabataTimer();

  // Screen Wake Lock while either Rest or Tabata timer is actively running
  useWakeLock(restTimer.isRunning || tabata.isRunning);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Apply Dark/Light theme cleanly on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? "dark" : "light");
    } catch {
      // Ignore storage errors
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", isDark ? "#0B0D10" : "#F4F6F8");
    }
  }, [isDark]);

  const loadWorkouts = useCallback(async () => {
    setLoadingLogs(true);
    const res = await fetchWorkoutLogs();
    setLogs(res.logs);
    setStorageMode(res.mode);
    setSyncNotice(res.error ?? null);
    setLoadingLogs(false);
  }, []);

  useEffect(() => {
    loadWorkouts();
  }, [loadWorkouts]);

  // Subscribe to Supabase realtime updates when connected
  useEffect(() => {
    if (storageMode !== "supabase") return;
    const unsubscribe = subscribeToWorkoutLogs(() => {
      loadWorkouts();
    });
    return unsubscribe;
  }, [storageMode, loadWorkouts]);

  const handleAddWorkout = useCallback(
    async (input: NewWorkoutInput): Promise<WorkoutLog | null> => {
      const res = await insertWorkoutLog(input);
      if (res.error) {
        setSyncNotice(res.error);
      }
      setStorageMode(res.mode);
      setLogs((prev) => {
        const filtered = prev.filter((item) => item.id !== res.log.id);
        return [res.log, ...filtered];
      });
      return res.log;
    },
    []
  );

  const handleSaveEdit = useCallback(
    async (
      id: string,
      updates: { exercise_name: string; weight_kg: number; reps: number; sets: number; memo: string }
    ) => {
      const res = await updateWorkoutLog(id, updates);
      if (res.error) {
        showToast(res.error);
        return;
      }
      if (res.log) {
        setLogs((prev) => prev.map((item) => (item.id === id ? res.log! : item)));
        showToast("운동 기록을 수정했습니다.");
      }
    },
    [showToast]
  );

  const handleDeleteWorkout = useCallback(
    async (id: string) => {
      const res = await deleteWorkoutLog(id);
      if (!res.ok) {
        showToast(res.error || "삭제에 실패했습니다.");
        return;
      }
      setLogs((prev) => prev.filter((item) => item.id !== id));
      showToast("기록을 삭제했습니다.");
    },
    [showToast]
  );

  const restRunningLabel = restTimer.isRunning
    ? `${Math.floor(Math.ceil(restTimer.remainingMs / 1000) / 60)}:${String(
        Math.ceil(restTimer.remainingMs / 1000) % 60
      ).padStart(2, "0")}`
    : null;

  const tabataRunningLabel = tabata.isRunning
    ? `${Math.ceil(tabata.phaseRemainingMs / 1000)}s`
    : null;

  return (
    <div className="min-h-screen bg-[#F4F6F8] dark:bg-[#0B0D10] text-[#111827] dark:text-[#F5F7FA] transition-colors duration-200">
      {/* Sticky Top App Bar (3-zone clean contract) */}
      <header className="sticky top-0 z-30 h-14 bg-[#F4F6F8]/85 dark:bg-[#0B0D10]/85 backdrop-blur-md border-b border-black/[0.06] dark:border-white/[0.07]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("home")}
            className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#111827] dark:text-[#F5F7FA] whitespace-nowrap shrink-0 cursor-pointer"
          >
            심플 짐 &amp; 타바타
          </button>

          {/* Zone 2: Desktop / iPad Navigation Links */}
          <nav
            aria-label="주요 메뉴"
            className="hidden md:flex items-center gap-7 text-sm font-semibold"
          >
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              const liveTimerHint =
                tab.id === "home" && activeTab !== "home" && restRunningLabel
                  ? ` ${restRunningLabel}`
                  : tab.id === "tabata" && activeTab !== "tabata" && tabataRunningLabel
                    ? ` ${tabataRunningLabel}`
                    : "";

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative py-4 whitespace-nowrap shrink-0 transition-colors cursor-pointer tabular-nums ${
                    isActive
                      ? "text-[#111827] dark:text-[#C8FF2E]"
                      : "text-[#64748B] dark:text-[#8B95A5] hover:text-[#111827] dark:hover:text-[#F5F7FA]"
                  }`}
                >
                  {tab.label}
                  {liveTimerHint}
                  {isActive && (
                    <span
                      className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#111827] dark:bg-[#C8FF2E]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Theme Toggle + Settings */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label={isDark ? "라이트 모드로 전환" : "다크 모드로 전환"}
              title={isDark ? "라이트 모드" : "다크 모드"}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#64748B] dark:text-[#8B95A5] hover:text-[#111827] dark:hover:text-[#F5F7FA] hover:bg-black/5 dark:hover:bg-white/5 active:scale-95 transition-all cursor-pointer"
            >
              {isDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Supabase 및 데이터 설정"
              title="설정"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#64748B] dark:text-[#8B95A5] hover:text-[#111827] dark:hover:text-[#F5F7FA] hover:bg-black/5 dark:hover:bg-white/5 active:scale-95 transition-all cursor-pointer"
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12">
        {syncNotice && (
          <div className="mb-4 rounded-2xl bg-white dark:bg-[#14181F] border border-[#FF5C35]/35 px-4 py-3 flex items-center justify-between gap-3 text-xs">
            <span className="text-[#111827] dark:text-[#F5F7FA]">{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="font-bold text-[#FF5C35] whitespace-nowrap shrink-0 cursor-pointer"
            >
              설정 확인
            </button>
          </div>
        )}

        {loadingLogs && logs.length === 0 ? (
          <div className="py-20 text-center text-sm text-[#64748B] dark:text-[#8B95A5]">
            운동 기록을 불러오는 중...
          </div>
        ) : (
          <>
            {activeTab === "home" && (
              <HomeTab
                logs={logs}
                restTimer={restTimer}
                onAddWorkout={handleAddWorkout}
                onToast={showToast}
              />
            )}

            {activeTab === "tabata" && <TabataTab tabata={tabata} onToast={showToast} />}

            {activeTab === "ai" && <AiAnalysisTab logs={logs} onToast={showToast} />}

            {activeTab === "history" && (
              <HistoryTab
                logs={logs}
                onEditWorkout={setEditingWorkout}
                onDeleteWorkout={handleDeleteWorkout}
              />
            )}
          </>
        )}
      </main>

      {/* Floating Bottom Tab Bar (Mobile only) */}
      <nav
        aria-label="하단 탭 내비게이션"
        className="md:hidden fixed bottom-3 left-3 right-3 z-40 rounded-3xl bg-white/88 dark:bg-[#14181F]/88 backdrop-blur-md border border-black/[0.08] dark:border-white/[0.1] shadow-lg shadow-black/15 pb-safe"
      >
        <div className="grid grid-cols-4 items-center h-16 px-1">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const badgeText =
              tab.id === "home" && !isActive && restRunningLabel
                ? restRunningLabel
                : tab.id === "tabata" && !isActive && tabataRunningLabel
                  ? tabataRunningLabel
                  : tab.label;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-2xl active:scale-[0.95] transition-all cursor-pointer ${
                  isActive
                    ? "text-[#111827] dark:text-[#C8FF2E]"
                    : "text-[#64748B] dark:text-[#8B95A5]"
                }`}
              >
                <Icon className={`w-5 h-5 ${isActive ? "stroke-[2.4]" : "stroke-[1.9]"}`} />
                <span className="text-[11px] font-semibold tracking-tight whitespace-nowrap tabular-nums">
                  {badgeText}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-4 py-2.5 rounded-2xl bg-[#111827] dark:bg-[#F5F7FA] text-white dark:text-[#0B0D10] text-xs sm:text-sm font-semibold shadow-xl whitespace-nowrap truncate"
        >
          {toastMsg}
        </div>
      )}

      {/* Edit Workout Sheet */}
      <EditWorkoutModal
        workout={editingWorkout}
        onClose={() => setEditingWorkout(null)}
        onSave={handleSaveEdit}
      />

      {/* Supabase & Data Settings Sheet */}
      <SettingsModal
        open={settingsOpen}
        storageMode={storageMode}
        onClose={() => setSettingsOpen(false)}
        onConfigChanged={loadWorkouts}
        onToast={showToast}
      />
    </div>
  );
}
