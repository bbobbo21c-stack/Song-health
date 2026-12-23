import React, { useEffect, useState } from "react";
import {
  Check,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  X,
} from "lucide-react";
import type { RestTimerState } from "../hooks/useRestTimer";
import { QUICK_MACHINES, type NewWorkoutInput, type QuickMachinePreset, type WorkoutLog } from "../types/workout";
import { parseWorkoutText } from "../utils/parser";

const LAST_RAW_INPUT_KEY = "simplegym_last_raw_input_v1";

function loadLastRawInput(): string {
  try {
    return localStorage.getItem(LAST_RAW_INPUT_KEY) ?? "";
  } catch {
    return "";
  }
}

interface HomeTabProps {
  logs: WorkoutLog[];
  restTimer: RestTimerState;
  onAddWorkout: (input: NewWorkoutInput) => Promise<WorkoutLog | null>;
  onToast: (msg: string) => void;
}

const REST_PRESETS = [60, 90, 120];

function formatClock(ms: number): string {
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatShortLabel(sec: number): string {
  const mins = Math.floor(sec / 60);
  const secs = sec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export const HomeTab: React.FC<HomeTabProps> = ({
  logs,
  restTimer,
  onAddWorkout,
  onToast,
}) => {
  const [rawInput, setRawInput] = useState<string>(loadLastRawInput);
  const [memoInput, setMemoInput] = useState("");
  const [showMemo, setShowMemo] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseErrorDetail, setParseErrorDetail] = useState<string | null>(null);

  // Quick machine card state
  const [selectedMachine, setSelectedMachine] = useState<QuickMachinePreset | null>(null);
  const [quickWeight, setQuickWeight] = useState(40);
  const [quickReps, setQuickReps] = useState(12);
  const [quickSets, setQuickSets] = useState(3);
  const [isQuickSaving, setIsQuickSaving] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(LAST_RAW_INPUT_KEY, rawInput);
    } catch {
      // Ignore storage errors
    }
  }, [rawInput]);

  const handleQuickTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = rawInput.trim();
    if (!trimmed || isParsing) return;

    setIsParsing(true);
    setParseErrorDetail(null);
    try {
      const { parsed, source, errorDetail } = await parseWorkoutText(trimmed);
      if (errorDetail) {
        setParseErrorDetail(errorDetail);
      }
      const saved = await onAddWorkout({
        exercise_name: parsed.exercise_name,
        weight_kg: parsed.weight_kg,
        reps: parsed.reps,
        sets: parsed.sets,
        raw_input: trimmed,
        memo: memoInput.trim() || null,
      });

      if (saved) {
        // Keep rawInput so the user can quickly tweak weight/reps for the next set
        setMemoInput("");
        setShowMemo(false);
        const weightLabel = saved.weight_kg > 0 ? `${saved.weight_kg}kg` : "맨몸";
        const suffix = source === "fallback" ? " (로컬 정규식 폴백 저장)" : "";
        onToast(`${saved.exercise_name} ${weightLabel} × ${saved.reps}회 × ${saved.sets}세트 저장됨${suffix}`);
      }
    } finally {
      setIsParsing(false);
    }
  };

  const handleSelectMachine = (machine: QuickMachinePreset) => {
    if (selectedMachine?.name === machine.name) {
      setSelectedMachine(null);
      return;
    }
    const recent = logs.find(
      (l) => l.exercise_name.replace(/\s+/g, "") === machine.name.replace(/\s+/g, "")
    );
    setSelectedMachine(machine);
    setQuickWeight(recent ? recent.weight_kg : machine.defaultWeight);
    setQuickReps(recent ? recent.reps : machine.defaultReps);
    setQuickSets(recent ? recent.sets : machine.defaultSets);
  };

  const handleQuickMachineSave = async () => {
    if (!selectedMachine || isQuickSaving) return;
    setIsQuickSaving(true);
    try {
      const saved = await onAddWorkout({
        exercise_name: selectedMachine.name,
        weight_kg: quickWeight,
        reps: quickReps,
        sets: quickSets,
        raw_input: `${selectedMachine.name} ${quickWeight}kg ${quickReps}회 ${quickSets}세트`,
        memo: null,
      });
      if (saved) {
        onToast(`${saved.exercise_name} ${saved.weight_kg}kg × ${saved.reps}회 × ${saved.sets}세트 저장됨`);
      }
    } finally {
      setIsQuickSaving(false);
    }
  };

  // SVG ring geometry
  const ringSize = 224;
  const strokeWidth = 10;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - restTimer.progress);

  const isRestZero = restTimer.remainingMs <= 0;

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 lg:gap-6 items-start">
      {/* Left Column on iPad/Desktop: Workout Input Only */}
      <section className="md:col-span-7 rounded-3xl bg-white dark:bg-[#14181F] border border-black/[0.07] dark:border-white/[0.08] p-5 sm:p-6">
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-base font-bold text-[#111827] dark:text-[#F5F7FA]">
            빠른 기록 입력
          </h2>
          <button
            type="button"
            onClick={() => setShowMemo((v) => !v)}
            className="text-xs font-medium text-[#64748B] dark:text-[#8B95A5] hover:text-[#111827] dark:hover:text-[#F5F7FA] py-1 px-2 rounded-lg transition-colors cursor-pointer"
          >
            {showMemo ? "메모 닫기" : "+ 메모 추가"}
          </button>
        </div>

        <form onSubmit={handleQuickTextSubmit} className="space-y-3">
          <div className="relative">
            <input
              type="text"
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder='예: 랫풀다운 40 12 3세트 / 체스트프레스 35kg 10회'
              disabled={isParsing}
              className="w-full h-13 pl-4 pr-11 rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] border border-black/[0.08] dark:border-white/[0.09] text-[#111827] dark:text-[#F5F7FA] placeholder:text-[#94A3B8] dark:placeholder:text-[#5B6472] text-[15px] focus:outline-none focus:ring-2 focus:ring-[#111827] dark:focus:ring-[#C8FF2E] transition-shadow"
            />
            {rawInput && !isParsing && (
              <button
                type="button"
                onClick={() => setRawInput("")}
                aria-label="입력 내용 지우기"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#64748B] dark:text-[#8B95A5] hover:text-[#111827] dark:hover:text-[#F5F7FA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {showMemo && (
            <input
              type="text"
              value={memoInput}
              onChange={(e) => setMemoInput(e.target.value)}
              placeholder="간단 메모 (예: 그립 좁게, 마지막 세트 RIR 1)"
              className="w-full h-11 px-4 rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] border border-black/[0.08] dark:border-white/[0.09] text-[#111827] dark:text-[#F5F7FA] placeholder:text-[#94A3B8] dark:placeholder:text-[#5B6472] text-sm focus:outline-none focus:ring-2 focus:ring-[#111827] dark:focus:ring-[#C8FF2E]"
            />
          )}

          <button
            type="submit"
            disabled={isParsing || !rawInput.trim()}
            className="w-full h-13 rounded-2xl bg-[#111827] dark:bg-[#C8FF2E] text-white dark:text-[#0B0D10] font-bold text-[15px] flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-45 disabled:active:scale-100 cursor-pointer"
          >
            {isParsing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>정리해서 저장 중...</span>
              </>
            ) : (
              <span>기록 저장</span>
            )}
          </button>

          {parseErrorDetail && (
            <div
              role="alert"
              className="rounded-2xl bg-[#FF5C35]/[0.08] border border-[#FF5C35]/30 px-3.5 py-2.5 text-[11px] font-mono leading-relaxed text-[#FF5C35] break-all"
            >
              AI 파싱 실패 (로컬 정규식으로 저장됨): {parseErrorDetail}
            </div>
          )}
        </form>

        {/* Quick Machine Cards */}
        <div className="mt-6 pt-5 border-t border-black/[0.06] dark:border-white/[0.07]">
          <div className="flex items-baseline justify-between mb-3">
            <span className="text-xs font-semibold text-[#64748B] dark:text-[#8B95A5]">
              자주 쓰는 머신 퀵 기록
            </span>
            <span className="text-xs text-[#64748B] dark:text-[#8B95A5]">
              탭해서 무게·횟수 바로 저장
            </span>
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
            {QUICK_MACHINES.map((machine) => {
              const isActive = selectedMachine?.name === machine.name;
              return (
                <button
                  key={machine.name}
                  type="button"
                  onClick={() => handleSelectMachine(machine)}
                  className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-2xl text-sm font-semibold whitespace-nowrap transition-all active:scale-[0.97] cursor-pointer border ${
                    isActive
                      ? "bg-[#111827] text-white border-[#111827] dark:bg-[#C8FF2E] dark:text-[#0B0D10] dark:border-[#C8FF2E]"
                      : "bg-[#F4F6F8] dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] border-transparent hover:border-black/10 dark:hover:border-white/15"
                  }`}
                >
                  {machine.name}
                </button>
              );
            })}
          </div>

          {selectedMachine && (
            <div className="mt-3.5 rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] p-4 border border-black/[0.06] dark:border-white/[0.07]">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <span className="text-sm font-bold text-[#111827] dark:text-[#F5F7FA]">
                    {selectedMachine.name}
                  </span>
                  <span className="ml-2 text-xs text-[#64748B] dark:text-[#8B95A5]">
                    {selectedMachine.category}
                  </span>
                </div>
                <span className="font-num text-xs font-semibold text-[#64748B] dark:text-[#8B95A5] tabular-nums">
                  볼륨 {Math.round(quickWeight * quickReps * quickSets).toLocaleString("ko-KR")}kg
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 mb-3.5">
                <div className="rounded-xl bg-white dark:bg-[#14181F] p-2.5 text-center border border-black/[0.05] dark:border-white/[0.06]">
                  <div className="text-[11px] text-[#64748B] dark:text-[#8B95A5] mb-1">무게(kg)</div>
                  <div className="font-num text-lg font-extrabold text-[#111827] dark:text-[#F5F7FA] tabular-nums mb-2">
                    {quickWeight}
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setQuickWeight((w) =>
                          Math.max(0, Number((w - selectedMachine.weightStep).toFixed(1)))
                        )
                      }
                      aria-label="무게 감소"
                      className="h-9 flex-1 rounded-lg bg-[#EDF0F4] dark:bg-[#1B202A] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setQuickWeight((w) => Number((w + selectedMachine.weightStep).toFixed(1)))
                      }
                      aria-label="무게 증가"
                      className="h-9 flex-1 rounded-lg bg-[#EDF0F4] dark:bg-[#1B202A] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-white dark:bg-[#14181F] p-2.5 text-center border border-black/[0.05] dark:border-white/[0.06]">
                  <div className="text-[11px] text-[#64748B] dark:text-[#8B95A5] mb-1">횟수</div>
                  <div className="font-num text-lg font-extrabold text-[#111827] dark:text-[#F5F7FA] tabular-nums mb-2">
                    {quickReps}
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setQuickReps((r) => Math.max(1, r - 1))}
                      aria-label="횟수 감소"
                      className="h-9 flex-1 rounded-lg bg-[#EDF0F4] dark:bg-[#1B202A] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickReps((r) => r + 1)}
                      aria-label="횟수 증가"
                      className="h-9 flex-1 rounded-lg bg-[#EDF0F4] dark:bg-[#1B202A] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-white dark:bg-[#14181F] p-2.5 text-center border border-black/[0.05] dark:border-white/[0.06]">
                  <div className="text-[11px] text-[#64748B] dark:text-[#8B95A5] mb-1">세트</div>
                  <div className="font-num text-lg font-extrabold text-[#111827] dark:text-[#F5F7FA] tabular-nums mb-2">
                    {quickSets}
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setQuickSets((s) => Math.max(1, s - 1))}
                      aria-label="세트 감소"
                      className="h-9 flex-1 rounded-lg bg-[#EDF0F4] dark:bg-[#1B202A] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickSets((s) => s + 1)}
                      aria-label="세트 증가"
                      className="h-9 flex-1 rounded-lg bg-[#EDF0F4] dark:bg-[#1B202A] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleQuickMachineSave}
                disabled={isQuickSaving}
                className="w-full h-12 rounded-2xl bg-[#111827] dark:bg-[#C8FF2E] text-white dark:text-[#0B0D10] font-bold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>{isQuickSaving ? "저장 중..." : "바로 기록 저장"}</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Right Column on iPad/Desktop: Prominent Rest Timer */}
      <section
        className={`md:col-span-5 rounded-3xl bg-white dark:bg-[#14181F] border transition-colors p-5 sm:p-6 ${
          restTimer.justFinished
            ? "border-[#C8FF2E] animate-rest-flash"
            : "border-black/[0.07] dark:border-white/[0.08]"
        }`}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-[#111827] dark:text-[#F5F7FA]">
              휴식 타이머
            </h2>
            <p className="text-xs text-[#64748B] dark:text-[#8B95A5] mt-0.5">
              {restTimer.isRunning
                ? "화면 꺼짐 방지 활성화됨"
                : isRestZero
                  ? "휴식 완료 · 다음 세트를 시작하세요"
                  : "세트 사이 휴식 시간을 맞춰보세요"}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4F6F8] dark:bg-[#0B0D10]">
            {REST_PRESETS.map((sec) => {
              const active = restTimer.durationSec === sec && !restTimer.isRunning;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => restTimer.selectDuration(sec)}
                  className={`min-h-[36px] px-2.5 rounded-lg text-xs font-bold tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? "bg-[#111827] text-white dark:bg-[#C8FF2E] dark:text-[#0B0D10]"
                      : "text-[#64748B] dark:text-[#8B95A5] hover:text-[#111827] dark:hover:text-[#F5F7FA]"
                  }`}
                >
                  {sec}초
                </button>
              );
            })}
          </div>
        </div>

        {/* Circular Progress Ring */}
        <div className="relative flex items-center justify-center my-5">
          <svg
            width={ringSize}
            height={ringSize}
            viewBox={`0 0 ${ringSize} ${ringSize}`}
            className="-rotate-90"
          >
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth={strokeWidth}
              className="text-black/[0.07] dark:text-white/[0.08]"
            />
            <circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              fill="none"
              stroke={isRestZero ? "#C8FF2E" : restTimer.isRunning ? "#38BDF8" : "#C8FF2E"}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-100 ease-linear"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-num text-5xl sm:text-[56px] font-extrabold tracking-tight text-[#111827] dark:text-[#F5F7FA] tabular-nums leading-none">
              {formatClock(restTimer.remainingMs)}
            </span>
            <span className="mt-2 text-xs font-medium text-[#64748B] dark:text-[#8B95A5] tabular-nums">
              {restTimer.isRunning
                ? "휴식 진행 중"
                : isRestZero
                  ? "완료!"
                  : `기본 ${formatShortLabel(restTimer.durationSec)}`}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={restTimer.toggle}
          className={`w-full h-14 rounded-2xl font-bold text-base flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer ${
            restTimer.isRunning
              ? "bg-[#38BDF8] text-[#0B0D10]"
              : "bg-[#111827] dark:bg-[#C8FF2E] text-white dark:text-[#0B0D10]"
          }`}
        >
          {restTimer.isRunning ? (
            <>
              <Pause className="w-5 h-5 fill-current" />
              <span>일시정지</span>
            </>
          ) : (
            <>
              <Play className="w-5 h-5 fill-current" />
              <span>
                {isRestZero || restTimer.remainingMs === restTimer.durationSec * 1000
                  ? `휴식 시작 (${formatShortLabel(restTimer.durationSec)})`
                  : "휴식 재개"}
              </span>
            </>
          )}
        </button>

        <div className="grid grid-cols-2 gap-2.5 mt-3">
          <button
            type="button"
            onClick={restTimer.reset}
            className="h-12 rounded-2xl bg-[#F4F6F8] dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] font-semibold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>리셋</span>
          </button>
          <button
            type="button"
            onClick={() => restTimer.addSeconds(15)}
            className="h-12 rounded-2xl bg-[#F4F6F8] dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] font-semibold text-sm flex items-center justify-center gap-1 tabular-nums active:scale-[0.98] transition-transform cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>15초</span>
          </button>
        </div>
      </section>
    </div>
  );
};
