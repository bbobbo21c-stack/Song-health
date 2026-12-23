import React, { useMemo, useState } from "react";
import { Pencil, Search, Trash2, X } from "lucide-react";
import type { WorkoutLog } from "../types/workout";
import { calcVolume, formatKoreanDateLabel, getLocalDateKey } from "../utils/parser";

interface HistoryTabProps {
  logs: WorkoutLog[];
  onEditWorkout: (workout: WorkoutLog) => void;
  onDeleteWorkout: (id: string) => Promise<void>;
}

interface ExerciseStat {
  name: string;
  maxWeight: number;
  bestVolume: number;
  sessions: number;
  latestWeight: number;
  recentVolumes: number[]; // oldest -> newest (up to 6 entries)
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  logs,
  onEditWorkout,
  onDeleteWorkout,
}) => {
  const [query, setQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const todayKey = useMemo(() => getLocalDateKey(new Date().toISOString()), []);
  const todayStats = useMemo(() => {
    const todayItems = logs.filter((l) => getLocalDateKey(l.created_at) === todayKey);
    const totalSets = todayItems.reduce((acc, item) => acc + item.sets, 0);
    const totalVolume = todayItems.reduce((acc, item) => acc + calcVolume(item), 0);
    const uniqueExercises = new Set(todayItems.map((l) => l.exercise_name)).size;
    return { totalSets, totalVolume, uniqueExercises, count: todayItems.length };
  }, [logs, todayKey]);

  // Compute per-exercise summaries across all logs
  const exerciseStats = useMemo<ExerciseStat[]>(() => {
    const map = new Map<string, WorkoutLog[]>();
    for (const log of logs) {
      const list = map.get(log.exercise_name) ?? [];
      list.push(log);
      map.set(log.exercise_name, list);
    }

    const result: ExerciseStat[] = [];
    map.forEach((items, name) => {
      // items are newest-first from logs
      const sortedChrono = [...items].sort((a, b) => (a.created_at > b.created_at ? 1 : -1));
      const maxWeight = Math.max(...items.map((i) => i.weight_kg));
      const bestVolume = Math.max(...items.map((i) => calcVolume(i)));
      const latestWeight = sortedChrono[sortedChrono.length - 1]?.weight_kg ?? 0;
      const recentVolumes = sortedChrono.slice(-6).map((i) => Math.max(1, calcVolume(i)));

      result.push({
        name,
        maxWeight,
        bestVolume,
        sessions: items.length,
        latestWeight,
        recentVolumes,
      });
    });

    return result
      .filter((stat) =>
        normalizedQuery ? stat.name.toLowerCase().includes(normalizedQuery) : true
      )
      .sort((a, b) => b.sessions - a.sessions || b.bestVolume - a.bestVolume)
      .slice(0, 8);
  }, [logs, normalizedQuery]);

  // Filter logs by search query
  const filteredLogs = useMemo(() => {
    if (!normalizedQuery) return logs;
    return logs.filter(
      (l) =>
        l.exercise_name.toLowerCase().includes(normalizedQuery) ||
        (l.memo && l.memo.toLowerCase().includes(normalizedQuery)) ||
        (l.raw_input && l.raw_input.toLowerCase().includes(normalizedQuery))
    );
  }, [logs, normalizedQuery]);

  // Group filtered logs by date
  const groupedByDate = useMemo(() => {
    const groups = new Map<string, WorkoutLog[]>();
    for (const log of filteredLogs) {
      const key = getLocalDateKey(log.created_at);
      const list = groups.get(key) ?? [];
      list.push(log);
      groups.set(key, list);
    }

    return Array.from(groups.entries())
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([dateKey, items]) => ({
        dateKey,
        label: formatKoreanDateLabel(dateKey),
        totalSets: items.reduce((acc, i) => acc + i.sets, 0),
        totalVolume: items.reduce((acc, i) => acc + calcVolume(i), 0),
        items,
      }));
  }, [filteredLogs]);

  return (
    <div className="space-y-5">
      {/* Today Workout Summary Card (moved from Home) */}
      <section className="rounded-3xl bg-white dark:bg-[#14181F] border border-black/[0.07] dark:border-white/[0.08] p-5">
        <div className="flex items-baseline justify-between mb-3.5">
          <h2 className="text-sm font-semibold text-[#64748B] dark:text-[#8B95A5]">
            오늘 운동 요약
          </h2>
          <span className="text-xs text-[#64748B] dark:text-[#8B95A5] tabular-nums">
            {todayStats.uniqueExercises > 0
              ? `${todayStats.uniqueExercises}개 종목 · ${todayStats.count}건 기록`
              : "오늘 기록 없음"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="text-xs text-[#64748B] dark:text-[#8B95A5] mb-1">오늘 총 세트</div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-num text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] dark:text-[#F5F7FA] tabular-nums">
                {todayStats.totalSets}
              </span>
              <span className="text-sm font-medium text-[#64748B] dark:text-[#8B95A5]">
                세트
              </span>
            </div>
          </div>

          <div className="pl-4 border-l border-black/[0.07] dark:border-white/[0.08]">
            <div className="text-xs text-[#64748B] dark:text-[#8B95A5] mb-1">오늘 총 볼륨</div>
            <div className="flex items-baseline gap-1.5">
              <span className="font-num text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] dark:text-[#C8FF2E] tabular-nums">
                {todayStats.totalVolume.toLocaleString("ko-KR")}
              </span>
              <span className="text-sm font-medium text-[#64748B] dark:text-[#8B95A5]">
                kg
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-[#64748B] dark:text-[#8B95A5] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="종목 또는 메모 검색 (예: 레그프레스, 랫풀다운)"
          className="w-full h-12 pl-11 pr-11 rounded-2xl bg-white dark:bg-[#14181F] border border-black/[0.08] dark:border-white/[0.08] text-sm text-[#111827] dark:text-[#F5F7FA] placeholder:text-[#94A3B8] dark:placeholder:text-[#5B6472] focus:outline-none focus:ring-2 focus:ring-[#111827] dark:focus:ring-[#C8FF2E]"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="검색어 지우기"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#64748B] dark:text-[#8B95A5] hover:text-[#111827] dark:hover:text-[#F5F7FA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Main Responsive Split on iPad/Desktop */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 lg:gap-6 items-start">
        {/* Exercise PR & Mini Volume Bar Trend Summary */}
        <section className="md:col-span-5 space-y-3">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="text-base font-bold text-[#111827] dark:text-[#F5F7FA]">
              종목별 최고 기록
            </h2>
            <span className="text-xs text-[#64748B] dark:text-[#8B95A5] tabular-nums">
              {exerciseStats.length}개 종목
            </span>
          </div>

          {exerciseStats.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#14181F] border border-black/[0.07] dark:border-white/[0.08] p-6 text-center text-sm text-[#64748B] dark:text-[#8B95A5]">
              표시할 종목 요약이 없습니다.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-3">
              {exerciseStats.map((stat) => {
                const maxBar = Math.max(...stat.recentVolumes, 1);
                const isSelected = normalizedQuery === stat.name.toLowerCase();

                return (
                  <button
                    key={stat.name}
                    type="button"
                    onClick={() => setQuery(isSelected ? "" : stat.name)}
                    className={`w-full text-left rounded-3xl bg-white dark:bg-[#14181F] border p-4 transition-all active:scale-[0.99] cursor-pointer ${
                      isSelected
                        ? "border-[#111827] dark:border-[#C8FF2E]"
                        : "border-black/[0.07] dark:border-white/[0.08] hover:border-black/15 dark:hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-bold text-[15px] text-[#111827] dark:text-[#F5F7FA] truncate">
                          {stat.name}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-[#64748B] dark:text-[#8B95A5] tabular-nums">
                          <span>누적 {stat.sessions}회</span>
                          <span aria-hidden="true">·</span>
                          <span>최고 볼륨 {stat.bestVolume.toLocaleString("ko-KR")}kg</span>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-[11px] text-[#64748B] dark:text-[#8B95A5]">최고 무게</div>
                        <div className="font-num text-xl font-extrabold text-[#111827] dark:text-[#C8FF2E] tabular-nums leading-tight">
                          {stat.maxWeight > 0 ? `${stat.maxWeight}kg` : "맨몸"}
                        </div>
                      </div>
                    </div>

                    {/* Simple Volume Bar Trend */}
                    <div className="mt-3.5 flex items-end gap-1.5 h-8" aria-label="최근 볼륨 추이">
                      {stat.recentVolumes.map((vol, i) => {
                        const pct = Math.max(18, Math.round((vol / maxBar) * 100));
                        const isLast = i === stat.recentVolumes.length - 1;
                        return (
                          <div
                            key={i}
                            className="flex-1 h-full flex items-end"
                            title={`${vol.toLocaleString("ko-KR")}kg`}
                          >
                            <div
                              className={`w-full rounded-t-md transition-all ${
                                isLast
                                  ? "bg-[#111827] dark:bg-[#C8FF2E]"
                                  : "bg-black/12 dark:bg-white/15"
                              }`}
                              style={{ height: `${pct}%` }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Date-grouped History List */}
        <section className="md:col-span-7 space-y-4">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="text-base font-bold text-[#111827] dark:text-[#F5F7FA]">
              날짜별 기록
            </h2>
            <span className="text-xs text-[#64748B] dark:text-[#8B95A5] tabular-nums">
              총 {filteredLogs.length}건
            </span>
          </div>

          {groupedByDate.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#14181F] border border-black/[0.07] dark:border-white/[0.08] p-10 text-center">
              <p className="text-sm font-medium text-[#64748B] dark:text-[#8B95A5]">
                {query ? `'${query}'에 해당하는 기록이 없습니다.` : "저장된 운동 기록이 아직 없습니다."}
              </p>
            </div>
          ) : (
            groupedByDate.map((group) => (
              <div
                key={group.dateKey}
                className="rounded-3xl bg-white dark:bg-[#14181F] border border-black/[0.07] dark:border-white/[0.08] p-5"
              >
                <div className="flex items-baseline justify-between gap-2 pb-3 mb-3 border-b border-black/[0.06] dark:border-white/[0.07]">
                  <h3 className="text-sm font-bold text-[#111827] dark:text-[#F5F7FA]">
                    {group.label}
                  </h3>
                  <div className="text-xs text-[#64748B] dark:text-[#8B95A5] tabular-nums flex items-center gap-1.5">
                    <span>{group.totalSets}세트</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#111827] dark:text-[#F5F7FA]">
                      {group.totalVolume.toLocaleString("ko-KR")}kg
                    </span>
                  </div>
                </div>

                <ul className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                  {group.items.map((item) => {
                    const vol = calcVolume(item);
                    const isConfirming = confirmDeleteId === item.id;
                    return (
                      <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-[15px] text-[#111827] dark:text-[#F5F7FA] truncate">
                              {item.exercise_name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-[#64748B] dark:text-[#8B95A5] tabular-nums">
                              <span className="font-semibold text-[#111827] dark:text-[#F5F7FA]">
                                {item.weight_kg > 0 ? `${item.weight_kg}kg` : "맨몸"}
                              </span>
                              <span aria-hidden="true">×</span>
                              <span>{item.reps}회</span>
                              <span aria-hidden="true">×</span>
                              <span>{item.sets}세트</span>
                              {vol > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{vol.toLocaleString("ko-KR")}kg</span>
                                </>
                              )}
                            </div>
                            {item.memo && (
                              <p className="mt-1 text-xs text-[#64748B] dark:text-[#8B95A5]">
                                {item.memo}
                              </p>
                            )}
                          </div>

                          {isConfirming ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteWorkout(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="h-9 px-3 rounded-xl bg-[#FF5C35] text-white text-xs font-bold active:scale-95 transition-transform cursor-pointer"
                              >
                                삭제
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="h-9 px-2.5 rounded-xl bg-[#EDF0F4] dark:bg-[#1B202A] text-[#64748B] dark:text-[#8B95A5] text-xs font-medium cursor-pointer"
                              >
                                취소
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center shrink-0">
                              <button
                                type="button"
                                onClick={() => onEditWorkout(item)}
                                aria-label={`${item.exercise_name} 수정`}
                                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#64748B] dark:text-[#8B95A5] hover:text-[#111827] dark:hover:text-[#F5F7FA] hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                aria-label={`${item.exercise_name} 삭제`}
                                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#64748B] dark:text-[#8B95A5] hover:text-[#FF5C35] hover:bg-[#FF5C35]/10 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
};
