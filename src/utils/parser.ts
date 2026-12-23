import type { ParsedWorkout, WorkoutLog } from "../types/workout";

const NAME_NORMALIZE_MAP: Record<string, string> = {
  랫풀: "랫풀다운",
  렛풀: "랫풀다운",
  렛풀다운: "랫풀다운",
  랫풀다운: "랫풀다운",
  체프: "체스트 프레스",
  체스트프레스: "체스트 프레스",
  레그프레스: "레그 프레스",
  레그익스텐션: "레그 익스텐션",
  레그컬: "레그 컬",
  시티드로우: "시티드 로우",
  숄더프레스: "숄더 프레스 머신",
  펙덱플라이: "펙덱 플라이",
  펙덱: "펙덱 플라이",
  케이블푸시다운: "케이블 푸시다운",
  벤치: "벤치 프레스",
  벤치프레스: "벤치 프레스",
  스쿼트: "스쿼트",
  풀업: "풀업",
  턱걸이: "풀업",
};

function normalizeExerciseName(rawName: string): string {
  const cleaned = rawName
    .replace(/[\d.,]+/g, " ")
    .replace(/(kg|킬로|회|개|세트|set|sets|reps|rep|x|\*|\/)/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "운동 기록";
  const compact = cleaned.replace(/\s+/g, "");
  return NAME_NORMALIZE_MAP[compact] ?? cleaned;
}

/**
 * Reliable regex fallback when Gemini API is unavailable or returns invalid JSON.
 * Handles examples like:
 * - "랫풀다운 40 12 3세트" -> { exercise_name: "랫풀다운", weight_kg: 40, reps: 12, sets: 3 }
 * - "체스트프레스 35kg 10회" -> { exercise_name: "체스트 프레스", weight_kg: 35, reps: 10, sets: 1 }
 * - "레그프레스 100 15 4" -> { exercise_name: "레그 프레스", weight_kg: 100, reps: 15, sets: 4 }
 * - "풀업 10회 4세트" -> { exercise_name: "풀업", weight_kg: 0, reps: 10, sets: 4 }
 */
export function fallbackParseWorkout(rawInput: string): ParsedWorkout {
  const trimmed = rawInput.trim();
  const exercise_name = normalizeExerciseName(trimmed);

  let weight_kg: number | null = null;
  let reps: number | null = null;
  let sets: number | null = null;

  // Explicit unit matches first
  const kgMatch = trimmed.match(/(\d+(?:\.\d+)?)\s*(?:kg|킬로|키로)/i);
  if (kgMatch) weight_kg = Number(kgMatch[1]);

  const repsMatch = trimmed.match(/(\d+)\s*(?:회|개|reps?|번)/i);
  if (repsMatch) reps = parseInt(repsMatch[1], 10);

  const setsMatch = trimmed.match(/(\d+)\s*(?:세트|sets?|s\b)/i);
  if (setsMatch) sets = parseInt(setsMatch[1], 10);

  // Extract all numbers in order for positional fallback
  const allNums = Array.from(trimmed.matchAll(/\d+(?:\.\d+)?/g)).map((m) => Number(m[0]));

  if (weight_kg === null && reps === null && sets === null) {
    if (allNums.length >= 3) {
      weight_kg = allNums[0];
      reps = Math.round(allNums[1]);
      sets = Math.round(allNums[2]);
    } else if (allNums.length === 2) {
      weight_kg = allNums[0];
      reps = Math.round(allNums[1]);
      sets = 1;
    } else if (allNums.length === 1) {
      weight_kg = allNums[0];
      reps = 10;
      sets = 1;
    }
  } else {
    // Fill missing slots from remaining unmatched numbers
    const remaining = allNums.filter((n) => {
      if (weight_kg !== null && n === weight_kg) return false;
      if (reps !== null && n === reps) return false;
      if (sets !== null && n === sets) return false;
      return true;
    });

    if (weight_kg === null && remaining.length > 0 && !(reps !== null && sets !== null)) {
      weight_kg = remaining.shift() ?? 0;
    }
    if (reps === null && remaining.length > 0) {
      reps = Math.round(remaining.shift() ?? 10);
    }
    if (sets === null && remaining.length > 0) {
      sets = Math.round(remaining.shift() ?? 1);
    }
  }

  return {
    exercise_name,
    weight_kg: Math.max(0, weight_kg ?? 0),
    reps: Math.max(1, reps ?? 10),
    sets: Math.max(1, sets ?? 1),
  };
}

export interface ParseWorkoutResult {
  parsed: ParsedWorkout;
  source: "gemini" | "fallback";
  errorDetail?: string;
}

export async function parseWorkoutText(rawInput: string): Promise<ParseWorkoutResult> {
  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);

    const response = await fetch("/api/parse-workout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rawInput }),
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    const rawBody = await response.text();
    let data: {
      parsed?: Partial<ParsedWorkout>;
      error?: string;
      detail?: string;
    } | null = null;
    try {
      data = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      data = null;
    }

    if (!response.ok) {
      const msg = data?.error || rawBody.replace(/\s+/g, " ").trim().slice(0, 140) || "응답 오류";
      const detail = data?.detail ? ` (${data.detail.slice(0, 120)})` : "";
      return {
        parsed: fallbackParseWorkout(rawInput),
        source: "fallback",
        errorDetail: `POST /api/parse-workout → HTTP ${response.status}: ${msg}${detail}`,
      };
    }

    if (
      data?.parsed &&
      typeof data.parsed.exercise_name === "string" &&
      Number.isFinite(Number(data.parsed.weight_kg)) &&
      Number.isFinite(Number(data.parsed.reps)) &&
      Number.isFinite(Number(data.parsed.sets))
    ) {
      return {
        parsed: {
          exercise_name: data.parsed.exercise_name.trim() || "운동 기록",
          weight_kg: Math.max(0, Number(data.parsed.weight_kg)),
          reps: Math.max(1, Math.round(Number(data.parsed.reps))),
          sets: Math.max(1, Math.round(Number(data.parsed.sets))),
        },
        source: "gemini",
      };
    }

    return {
      parsed: fallbackParseWorkout(rawInput),
      source: "fallback",
      errorDetail: `POST /api/parse-workout → HTTP ${response.status}: JSON 파싱 결과 형식 오류`,
    };
  } catch (err) {
    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    return {
      parsed: fallbackParseWorkout(rawInput),
      source: "fallback",
      errorDetail: `POST /api/parse-workout → 요청 예외: ${msg}`,
    };
  }
}

export function calcVolume(log: Pick<WorkoutLog, "weight_kg" | "reps" | "sets">): number {
  return Math.round((Number(log.weight_kg) || 0) * (Number(log.reps) || 0) * (Number(log.sets) || 1));
}

export function getLocalDateKey(isoString: string): string {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString.slice(0, 10);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatKoreanDateLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
  const todayKey = getLocalDateKey(new Date().toISOString());
  const prefix = dateKey === todayKey ? "오늘 · " : "";
  return `${prefix}${m}월 ${d}일 (${weekdays[date.getDay()]})`;
}

export function formatWeeklyLogsForClipboard(logs: WorkoutLog[]): string {
  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  let targetLogs = logs.filter((l) => now - new Date(l.created_at).getTime() <= sevenDaysMs);
  let periodLabel = "최근 7일";

  if (targetLogs.length === 0 && logs.length > 0) {
    targetLogs = logs.slice(0, 30);
    periodLabel = "최근 기록";
  }

  if (targetLogs.length === 0) {
    return "[심플 짐 & 타바타] 저장된 운동 기록이 아직 없습니다.";
  }

  const grouped = new Map<string, WorkoutLog[]>();
  for (const log of targetLogs) {
    const key = getLocalDateKey(log.created_at);
    const list = grouped.get(key) ?? [];
    list.push(log);
    grouped.set(key, list);
  }

  let totalSets = 0;
  let totalVolume = 0;
  const lines: string[] = [`[심플 짐 & 타바타 - ${periodLabel} 운동 기록]`];

  const sortedDates = Array.from(grouped.keys()).sort((a, b) => (a < b ? 1 : -1));
  for (const dateKey of sortedDates) {
    const dayLogs = grouped.get(dateKey) ?? [];
    const daySets = dayLogs.reduce((acc, item) => acc + item.sets, 0);
    const dayVol = dayLogs.reduce((acc, item) => acc + calcVolume(item), 0);
    totalSets += daySets;
    totalVolume += dayVol;

    lines.push(`\n${dateKey} (${daySets}세트 / 볼륨 ${dayVol.toLocaleString("ko-KR")}kg)`);
    for (const item of dayLogs) {
      const weightText = item.weight_kg > 0 ? `${item.weight_kg}kg` : "맨몸";
      const memoText = item.memo ? ` - ${item.memo}` : "";
      lines.push(`- ${item.exercise_name}: ${weightText} × ${item.reps}회 × ${item.sets}세트${memoText}`);
    }
  }

  lines.push(`\n합계: 총 ${totalSets}세트 · 총 볼륨 ${totalVolume.toLocaleString("ko-KR")}kg`);
  return lines.join("\n");
}
