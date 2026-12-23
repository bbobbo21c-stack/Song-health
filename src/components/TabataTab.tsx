import React, { useState } from "react";
import {
  BookmarkPlus,
  CheckCircle2,
  Flame,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Timer,
  Wind,
  X,
} from "lucide-react";
import type { TabataPhase, TabataTimerController } from "../hooks/useTabataTimer";

interface TabataTabProps {
  tabata: TabataTimerController;
  onToast: (msg: string) => void;
}

function formatTotalClock(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

interface PhaseVisual {
  label: string;
  sublabel: string;
  color: string;
  glowBg: string;
  buttonBg: string;
  buttonText: string;
  icon: React.ReactNode;
}

function getPhaseVisual(phase: TabataPhase): PhaseVisual {
  switch (phase) {
    case "prep":
      return {
        label: "준비",
        sublabel: "자세를 잡고 곧 시작합니다",
        color: "#F59E0B",
        glowBg: "radial-gradient(circle at 50% 38%, rgba(245, 158, 11, 0.22), transparent 68%)",
        buttonBg: "bg-[#F59E0B]",
        buttonText: "text-[#0B0D10]",
        icon: <Timer className="w-5 h-5" />,
      };
    case "work":
      return {
        label: "운동",
        sublabel: "최대 집중으로 밀어붙이세요",
        color: "#FF5C35",
        glowBg: "radial-gradient(circle at 50% 38%, rgba(255, 92, 53, 0.26), transparent 68%)",
        buttonBg: "bg-[#FF5C35]",
        buttonText: "text-white",
        icon: <Flame className="w-5 h-5" />,
      };
    case "rest":
      return {
        label: "휴식",
        sublabel: "호흡을 고르고 다음 세트 준비",
        color: "#38BDF8",
        glowBg: "radial-gradient(circle at 50% 38%, rgba(56, 189, 248, 0.24), transparent 68%)",
        buttonBg: "bg-[#38BDF8]",
        buttonText: "text-[#0B0D10]",
        icon: <Wind className="w-5 h-5" />,
      };
    case "done":
      return {
        label: "완료",
        sublabel: "모든 세트를 마쳤습니다",
        color: "#C8FF2E",
        glowBg: "radial-gradient(circle at 50% 38%, rgba(200, 255, 46, 0.24), transparent 68%)",
        buttonBg: "bg-[#C8FF2E]",
        buttonText: "text-[#0B0D10]",
        icon: <CheckCircle2 className="w-5 h-5" />,
      };
    default:
      return {
        label: "대기",
        sublabel: "시작 버튼을 누르면 바로 출발합니다",
        color: "#FF5C35",
        glowBg: "radial-gradient(circle at 50% 38%, rgba(255, 92, 53, 0.08), transparent 65%)",
        buttonBg: "bg-[#111827] dark:bg-[#C8FF2E]",
        buttonText: "text-white dark:text-[#0B0D10]",
        icon: <Flame className="w-5 h-5" />,
      };
  }
}

export const TabataTab: React.FC<TabataTabProps> = ({ tabata, onToast }) => {
  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetName, setPresetName] = useState("");

  const visual = getPhaseVisual(tabata.phase);
  const displaySec =
    tabata.phase === "idle"
      ? tabata.config.prepSec > 0
        ? tabata.config.prepSec
        : tabata.config.workSec
      : tabata.phase === "done"
        ? 0
        : Math.ceil(tabata.phaseRemainingMs / 1000);

  const ringSize = 264;
  const strokeWidth = 12;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - tabata.phaseProgress);

  const isLocked = tabata.phase !== "idle" && tabata.phase !== "done";

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    tabata.saveCustomPreset(trimmed);
    setPresetName("");
    setShowPresetForm(false);
    onToast(`'${trimmed}' 프리셋을 저장했습니다.`);
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 lg:gap-6 items-start">
      {/* Main Immersive Timer Display */}
      <section
        className="md:col-span-7 relative overflow-hidden rounded-3xl bg-white dark:bg-[#14181F] border border-black/[0.07] dark:border-white/[0.08] p-5 sm:p-7 transition-all duration-500"
        style={{ backgroundImage: visual.glowBg }}
      >
        {/* Top Metrics Strip */}
        <div className="flex items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-2" style={{ color: tabata.phase === "idle" ? undefined : visual.color }}>
            {visual.icon}
            <span className="text-base font-extrabold tracking-tight">
              {visual.label}
            </span>
          </div>

          <div className="flex items-center gap-4 text-sm tabular-nums">
            <div className="text-right">
              <span className="text-xs text-[#64748B] dark:text-[#8B95A5] mr-1.5">세트</span>
              <span className="font-num font-extrabold text-[#111827] dark:text-[#F5F7FA]">
                {String(tabata.currentSet).padStart(2, "0")} / {String(tabata.config.sets).padStart(2, "0")}
              </span>
            </div>
            <div className="text-right pl-4 border-l border-black/[0.08] dark:border-white/[0.08]">
              <span className="text-xs text-[#64748B] dark:text-[#8B95A5] mr-1.5">남은 시간</span>
              <span className="font-num font-extrabold text-[#111827] dark:text-[#F5F7FA]">
                {formatTotalClock(tabata.totalRemainingSec)}
              </span>
            </div>
          </div>
        </div>

        {/* Giant Countdown Ring */}
        <div className="relative flex items-center justify-center my-4 sm:my-6">
          <svg
            width={ringSize}
            height={ringSize}
            viewBox={`0 0 ${ringSize} ${ringSize}`}
            className="-rotate-90 max-w-full h-auto"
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
              stroke={visual.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset,stroke] duration-150 ease-linear"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
            <span
              className="font-num text-7xl sm:text-8xl font-extrabold tracking-tight leading-none tabular-nums transition-colors duration-300"
              style={{ color: tabata.phase === "idle" ? undefined : visual.color }}
            >
              {String(displaySec).padStart(2, "0")}
            </span>
            <span className="mt-3 text-xs sm:text-sm font-medium text-[#64748B] dark:text-[#8B95A5]">
              {visual.sublabel}
            </span>
          </div>
        </div>

        {/* Set Progress Dots Strip (Clean linear segments) */}
        <div className="flex gap-1.5 mb-6" aria-label={`총 ${tabata.config.sets}세트 중 ${tabata.currentSet}세트`}>
          {Array.from({ length: tabata.config.sets }).map((_, idx) => {
            const setNum = idx + 1;
            const completed =
              tabata.phase === "done" ||
              setNum < tabata.currentSet ||
              (setNum === tabata.currentSet && tabata.phase === "rest");
            const active =
              tabata.phase !== "idle" && tabata.phase !== "done" && setNum === tabata.currentSet && !completed;
            return (
              <div
                key={setNum}
                className="h-1.5 flex-1 rounded-full transition-colors duration-300"
                style={{
                  backgroundColor: completed
                    ? "#C8FF2E"
                    : active
                      ? visual.color
                      : "rgba(139, 149, 165, 0.22)",
                }}
              />
            );
          })}
        </div>

        {/* Controls */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={tabata.reset}
            aria-label="타바타 리셋"
            className="h-14 w-14 shrink-0 rounded-2xl bg-[#F4F6F8] dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] flex items-center justify-center active:scale-[0.96] transition-transform cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={tabata.toggle}
            className={`flex-1 h-14 rounded-2xl font-bold text-base flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer ${visual.buttonBg} ${visual.buttonText}`}
          >
            {tabata.isRunning ? (
              <>
                <Pause className="w-5 h-5 fill-current" />
                <span>일시정지</span>
              </>
            ) : (
              <>
                <Play className="w-5 h-5 fill-current" />
                <span>
                  {tabata.phase === "idle"
                    ? "타바타 시작"
                    : tabata.phase === "done"
                      ? "다시 시작"
                      : "계속 진행"}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={tabata.skipPhase}
            disabled={!isLocked}
            aria-label="다음 구간으로 건너뛰기"
            className="h-14 w-14 shrink-0 rounded-2xl bg-[#F4F6F8] dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] flex items-center justify-center active:scale-[0.96] transition-transform disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>
      </section>

      {/* Right Column: Steppers & Presets */}
      <div className="md:col-span-5 space-y-5">
        {/* Stepper Controls */}
        <section className="rounded-3xl bg-white dark:bg-[#14181F] border border-black/[0.07] dark:border-white/[0.08] p-5">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="text-base font-bold text-[#111827] dark:text-[#F5F7FA]">
              인터벌 설정
            </h2>
            <span className="text-xs text-[#64748B] dark:text-[#8B95A5] tabular-nums">
              총 {formatTotalClock(tabata.totalWorkoutSec)}
            </span>
          </div>

          <div className="space-y-2.5">
            <StepperRow
              label="준비 시간"
              unit="초"
              value={tabata.config.prepSec}
              accentColor="#F59E0B"
              disabled={isLocked}
              onDecrement={() => tabata.updateConfig({ prepSec: tabata.config.prepSec - 5 })}
              onIncrement={() => tabata.updateConfig({ prepSec: tabata.config.prepSec + 5 })}
            />
            <StepperRow
              label="운동 시간"
              unit="초"
              value={tabata.config.workSec}
              accentColor="#FF5C35"
              disabled={isLocked}
              onDecrement={() => tabata.updateConfig({ workSec: tabata.config.workSec - 5 })}
              onIncrement={() => tabata.updateConfig({ workSec: tabata.config.workSec + 5 })}
            />
            <StepperRow
              label="휴식 시간"
              unit="초"
              value={tabata.config.restSec}
              accentColor="#38BDF8"
              disabled={isLocked}
              onDecrement={() => tabata.updateConfig({ restSec: tabata.config.restSec - 5 })}
              onIncrement={() => tabata.updateConfig({ restSec: tabata.config.restSec + 5 })}
            />
            <StepperRow
              label="세트 수"
              unit="세트"
              value={tabata.config.sets}
              accentColor="#C8FF2E"
              disabled={isLocked}
              onDecrement={() => tabata.updateConfig({ sets: tabata.config.sets - 1 })}
              onIncrement={() => tabata.updateConfig({ sets: tabata.config.sets + 1 })}
            />
          </div>

          {isLocked && (
            <p className="mt-3 text-xs text-[#64748B] dark:text-[#8B95A5]">
              진행 중에는 설정이 잠깁니다. 리셋 후 변경할 수 있습니다.
            </p>
          )}
        </section>

        {/* Presets Card */}
        <section className="rounded-3xl bg-white dark:bg-[#14181F] border border-black/[0.07] dark:border-white/[0.08] p-5">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-base font-bold text-[#111827] dark:text-[#F5F7FA]">
              프리셋
            </h2>
            <button
              type="button"
              onClick={() => setShowPresetForm((v) => !v)}
              className="min-h-[36px] px-3 rounded-xl bg-[#F4F6F8] dark:bg-[#1B202A] text-xs font-semibold text-[#111827] dark:text-[#F5F7FA] flex items-center gap-1.5 active:scale-[0.97] transition-transform cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>현재 설정 저장</span>
            </button>
          </div>

          {showPresetForm && (
            <form onSubmit={handleSavePreset} className="flex gap-2 mb-3.5">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="프리셋 이름 (예: 실내 바이크)"
                maxLength={24}
                className="flex-1 h-11 px-3.5 rounded-xl bg-[#F4F6F8] dark:bg-[#0B0D10] border border-black/10 dark:border-white/[0.09] text-sm text-[#111827] dark:text-[#F5F7FA] focus:outline-none focus:ring-2 focus:ring-[#C8FF2E]"
              />
              <button
                type="submit"
                disabled={!presetName.trim()}
                className="h-11 px-4 rounded-xl bg-[#111827] dark:bg-[#C8FF2E] text-white dark:text-[#0B0D10] text-xs font-bold whitespace-nowrap active:scale-95 transition-transform disabled:opacity-45 cursor-pointer"
              >
                저장
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-2">
            {tabata.presets.map((preset) => {
              const isSelected =
                preset.config.prepSec === tabata.config.prepSec &&
                preset.config.workSec === tabata.config.workSec &&
                preset.config.restSec === tabata.config.restSec &&
                preset.config.sets === tabata.config.sets;

              return (
                <div
                  key={preset.id}
                  className={`flex items-center justify-between gap-2 rounded-2xl border transition-colors ${
                    isSelected
                      ? "bg-[#111827] text-white border-[#111827] dark:bg-[#1B202A] dark:text-[#F5F7FA] dark:border-[#C8FF2E]/60"
                      : "bg-[#F4F6F8] dark:bg-[#0B0D10] text-[#111827] dark:text-[#F5F7FA] border-transparent hover:border-black/10 dark:hover:border-white/10"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => tabata.applyPreset(preset)}
                    className="flex-1 min-h-[48px] px-4 py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="text-sm font-bold truncate">{preset.name}</span>
                    <span
                      className={`font-num text-xs tabular-nums shrink-0 ${
                        isSelected
                          ? "text-white/75 dark:text-[#C8FF2E]"
                          : "text-[#64748B] dark:text-[#8B95A5]"
                      }`}
                    >
                      {preset.config.workSec}s / {preset.config.restSec}s × {preset.config.sets}
                    </span>
                  </button>

                  {!preset.isDefault && (
                    <button
                      type="button"
                      onClick={() => tabata.deleteCustomPreset(preset.id)}
                      aria-label={`${preset.name} 프리셋 삭제`}
                      className="min-h-[44px] min-w-[40px] mr-1 flex items-center justify-center rounded-xl text-[#8B95A5] hover:text-[#FF5C35] transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

interface StepperRowProps {
  label: string;
  unit: string;
  value: number;
  accentColor: string;
  disabled: boolean;
  onDecrement: () => void;
  onIncrement: () => void;
}

const StepperRow: React.FC<StepperRowProps> = ({
  label,
  unit,
  value,
  accentColor,
  disabled,
  onDecrement,
  onIncrement,
}) => {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] px-4 py-2.5">
      <div className="flex items-center gap-2.5">
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: accentColor }}
          aria-hidden="true"
        />
        <span className="text-sm font-semibold text-[#111827] dark:text-[#F5F7FA]">
          {label}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onDecrement}
          disabled={disabled}
          aria-label={`${label} 감소`}
          className="h-11 w-11 rounded-xl bg-white dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] flex items-center justify-center active:scale-95 transition-transform disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <Minus className="w-4 h-4" />
        </button>

        <div className="w-16 text-center font-num text-base font-extrabold text-[#111827] dark:text-[#F5F7FA] tabular-nums">
          {value}
          <span className="text-xs font-medium text-[#64748B] dark:text-[#8B95A5] ml-0.5">
            {unit}
          </span>
        </div>

        <button
          type="button"
          onClick={onIncrement}
          disabled={disabled}
          aria-label={`${label} 증가`}
          className="h-11 w-11 rounded-xl bg-white dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] flex items-center justify-center active:scale-95 transition-transform disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
