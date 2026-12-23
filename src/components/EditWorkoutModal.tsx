import React, { useEffect, useState } from "react";
import { X, Minus, Plus } from "lucide-react";
import type { WorkoutLog } from "../types/workout";

interface EditWorkoutModalProps {
  workout: WorkoutLog | null;
  onClose: () => void;
  onSave: (
    id: string,
    updates: { exercise_name: string; weight_kg: number; reps: number; sets: number; memo: string }
  ) => Promise<void>;
}

export const EditWorkoutModal: React.FC<EditWorkoutModalProps> = ({
  workout,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState("");
  const [weight, setWeight] = useState(0);
  const [reps, setReps] = useState(10);
  const [sets, setSets] = useState(3);
  const [memo, setMemo] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!workout) return;
    setName(workout.exercise_name);
    setWeight(workout.weight_kg);
    setReps(workout.reps);
    setSets(workout.sets);
    setMemo(workout.memo ?? "");
  }, [workout]);

  if (!workout) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(workout.id, {
        exercise_name: name.trim(),
        weight_kg: Math.max(0, Number(weight) || 0),
        reps: Math.max(1, Math.round(Number(reps) || 1)),
        sets: Math.max(1, Math.round(Number(sets) || 1)),
        memo: memo.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="운동 기록 수정"
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#14181F] border-t sm:border border-black/10 dark:border-white/[0.08] p-5 pb-8 sm:pb-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/15 mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-5">
          <h3 className="text-lg font-bold text-[#111827] dark:text-[#F5F7FA]">
            기록 수정
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#64748B] dark:text-[#8B95A5] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#64748B] dark:text-[#8B95A5] mb-1.5">
              운동 종목명
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-12 px-4 rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] border border-black/10 dark:border-white/[0.08] text-[#111827] dark:text-[#F5F7FA] text-base focus:outline-none focus:ring-2 focus:ring-[#C8FF2E]"
              required
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] border border-black/[0.06] dark:border-white/[0.06] p-2.5">
              <span className="block text-xs text-[#64748B] dark:text-[#8B95A5] text-center mb-1.5">
                무게 (kg)
              </span>
              <input
                type="number"
                step="0.5"
                min="0"
                value={weight}
                onChange={(e) => setWeight(Math.max(0, Number(e.target.value)))}
                className="w-full text-center font-num text-xl font-bold bg-transparent text-[#111827] dark:text-[#F5F7FA] focus:outline-none tabular-nums"
              />
              <div className="flex justify-center gap-1 mt-2">
                <button
                  type="button"
                  onClick={() => setWeight((w) => Math.max(0, Number((w - 2.5).toFixed(1))))}
                  aria-label="무게 2.5kg 감소"
                  className="h-9 flex-1 flex items-center justify-center rounded-xl bg-white dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] active:scale-[0.96] transition-transform"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setWeight((w) => Number((w + 2.5).toFixed(1)))}
                  aria-label="무게 2.5kg 증가"
                  className="h-9 flex-1 flex items-center justify-center rounded-xl bg-white dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] active:scale-[0.96] transition-transform"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] border border-black/[0.06] dark:border-white/[0.06] p-2.5">
              <span className="block text-xs text-[#64748B] dark:text-[#8B95A5] text-center mb-1.5">
                횟수
              </span>
              <input
                type="number"
                min="1"
                value={reps}
                onChange={(e) => setReps(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full text-center font-num text-xl font-bold bg-transparent text-[#111827] dark:text-[#F5F7FA] focus:outline-none tabular-nums"
              />
              <div className="flex justify-center gap-1 mt-2">
                <button
                  type="button"
                  onClick={() => setReps((r) => Math.max(1, r - 1))}
                  aria-label="횟수 감소"
                  className="h-9 flex-1 flex items-center justify-center rounded-xl bg-white dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] active:scale-[0.96] transition-transform"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setReps((r) => r + 1)}
                  aria-label="횟수 증가"
                  className="h-9 flex-1 flex items-center justify-center rounded-xl bg-white dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] active:scale-[0.96] transition-transform"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] border border-black/[0.06] dark:border-white/[0.06] p-2.5">
              <span className="block text-xs text-[#64748B] dark:text-[#8B95A5] text-center mb-1.5">
                세트
              </span>
              <input
                type="number"
                min="1"
                value={sets}
                onChange={(e) => setSets(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full text-center font-num text-xl font-bold bg-transparent text-[#111827] dark:text-[#F5F7FA] focus:outline-none tabular-nums"
              />
              <div className="flex justify-center gap-1 mt-2">
                <button
                  type="button"
                  onClick={() => setSets((s) => Math.max(1, s - 1))}
                  aria-label="세트 감소"
                  className="h-9 flex-1 flex items-center justify-center rounded-xl bg-white dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] active:scale-[0.96] transition-transform"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSets((s) => s + 1)}
                  aria-label="세트 증가"
                  className="h-9 flex-1 flex items-center justify-center rounded-xl bg-white dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] active:scale-[0.96] transition-transform"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#64748B] dark:text-[#8B95A5] mb-1.5">
              메모 (선택)
            </label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="예: 그립 넓게, 마지막 세트 빡셈"
              className="w-full h-11 px-4 rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] border border-black/10 dark:border-white/[0.08] text-[#111827] dark:text-[#F5F7FA] text-sm focus:outline-none focus:ring-2 focus:ring-[#C8FF2E]"
            />
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-12 rounded-2xl bg-[#EDF0F4] dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] font-semibold text-sm active:scale-[0.98] transition-transform"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-[1.4] h-12 rounded-2xl bg-[#111827] dark:bg-[#C8FF2E] text-white dark:text-[#0B0D10] font-bold text-sm active:scale-[0.98] transition-transform disabled:opacity-50"
            >
              {saving ? "저장 중..." : "수정 저장"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
