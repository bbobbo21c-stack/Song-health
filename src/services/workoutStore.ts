import { createClient, type SupabaseClient, type RealtimeChannel } from "@supabase/supabase-js";
import type { NewWorkoutInput, SupabaseConfig, WorkoutLog } from "../types/workout";

const LOCAL_LOGS_KEY = "simplegym_workout_logs_v1";
const SUPABASE_CONFIG_KEY = "simplegym_supabase_config_v1";

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getSavedSupabaseConfig(): SupabaseConfig | null {
  try {
    const raw = localStorage.getItem(SUPABASE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConfig>;
      if (parsed.url?.trim() && parsed.anonKey?.trim()) {
        return { url: parsed.url.trim(), anonKey: parsed.anonKey.trim() };
      }
    }
  } catch {
    // Ignore storage read errors
  }

  const envUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey };
  }

  return null;
}

export function hasCustomSupabaseConfig(): boolean {
  try {
    return Boolean(localStorage.getItem(SUPABASE_CONFIG_KEY));
  } catch {
    return false;
  }
}

export function saveSupabaseConfig(config: SupabaseConfig | null): void {
  if (!config || !config.url.trim() || !config.anonKey.trim()) {
    localStorage.removeItem(SUPABASE_CONFIG_KEY);
    cachedClient = null;
    cachedConfigSignature = "";
    return;
  }
  localStorage.setItem(
    SUPABASE_CONFIG_KEY,
    JSON.stringify({ url: config.url.trim(), anonKey: config.anonKey.trim() })
  );
  cachedClient = null;
  cachedConfigSignature = "";
}

let cachedClient: SupabaseClient | null = null;
let cachedConfigSignature = "";

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSavedSupabaseConfig();
  if (!cfg) return null;

  const sig = `${cfg.url}::${cfg.anonKey}`;
  if (cachedClient && cachedConfigSignature === sig) {
    return cachedClient;
  }

  try {
    cachedClient = createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    cachedConfigSignature = sig;
    return cachedClient;
  } catch {
    return null;
  }
}

export function getStorageMode(): "supabase" | "local" {
  return getSupabaseClient() ? "supabase" : "local";
}

function readLocalLogs(): WorkoutLog[] {
  try {
    const raw = localStorage.getItem(LOCAL_LOGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => ({
        id: String(item.id || generateUuid()),
        created_at: String(item.created_at || new Date().toISOString()),
        exercise_name: String(item.exercise_name || "운동 기록"),
        weight_kg: Number(item.weight_kg) || 0,
        reps: Math.max(1, Number(item.reps) || 10),
        sets: Math.max(1, Number(item.sets) || 1),
        raw_input: item.raw_input ?? null,
        memo: item.memo ?? null,
      }))
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  } catch {
    return [];
  }
}

function writeLocalLogs(logs: WorkoutLog[]): void {
  try {
    localStorage.setItem(LOCAL_LOGS_KEY, JSON.stringify(logs));
  } catch {
    // Ignore quota errors
  }
}

function normalizeRow(row: Record<string, unknown>): WorkoutLog {
  return {
    id: String(row.id),
    created_at: String(row.created_at || new Date().toISOString()),
    exercise_name: String(row.exercise_name || "운동 기록"),
    weight_kg: Number(row.weight_kg) || 0,
    reps: Math.max(1, Number(row.reps) || 1),
    sets: Math.max(1, Number(row.sets) || 1),
    raw_input: typeof row.raw_input === "string" ? row.raw_input : null,
    memo: typeof row.memo === "string" ? row.memo : null,
  };
}

export async function fetchWorkoutLogs(): Promise<{ logs: WorkoutLog[]; mode: "supabase" | "local"; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { logs: readLocalLogs(), mode: "local" };
  }

  try {
    const { data, error } = await client
      .from("workout_logs")
      .select("id, created_at, exercise_name, weight_kg, reps, sets, raw_input, memo")
      .order("created_at", { ascending: false })
      .limit(300);

    if (error) {
      return {
        logs: readLocalLogs(),
        mode: "local",
        error: `Supabase 조회 실패 (${error.message}). 임시 로컬 기록을 표시합니다.`,
      };
    }

    const normalized = (data ?? []).map((row) => normalizeRow(row as Record<string, unknown>));
    return { logs: normalized, mode: "supabase" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "네트워크 오류";
    return {
      logs: readLocalLogs(),
      mode: "local",
      error: `Supabase 연결 오류 (${msg}). 임시 로컬 모드로 표시합니다.`,
    };
  }
}

export async function insertWorkoutLog(
  input: NewWorkoutInput
): Promise<{ log: WorkoutLog; mode: "supabase" | "local"; error?: string }> {
  const payload = {
    exercise_name: input.exercise_name.trim() || "운동 기록",
    weight_kg: Math.max(0, Number(input.weight_kg) || 0),
    reps: Math.max(1, Math.round(Number(input.reps) || 1)),
    sets: Math.max(1, Math.round(Number(input.sets) || 1)),
    raw_input: input.raw_input?.trim() || null,
    memo: input.memo?.trim() || null,
  };

  const client = getSupabaseClient();
  if (client) {
    try {
      const { data, error } = await client
        .from("workout_logs")
        .insert(payload)
        .select("id, created_at, exercise_name, weight_kg, reps, sets, raw_input, memo")
        .single();

      if (!error && data) {
        return { log: normalizeRow(data as Record<string, unknown>), mode: "supabase" };
      }

      // Fallback to local save if Supabase write failed
      const localLog = saveSingleLocalLog(payload);
      return {
        log: localLog,
        mode: "local",
        error: `Supabase 저장 실패 (${error?.message || "권한/테이블 확인 필요"}). 로컬에 임시 저장했습니다.`,
      };
    } catch (err) {
      const localLog = saveSingleLocalLog(payload);
      return {
        log: localLog,
        mode: "local",
        error: `Supabase 연결 실패 (${err instanceof Error ? err.message : "오류"}). 로컬에 임시 저장했습니다.`,
      };
    }
  }

  const localLog = saveSingleLocalLog(payload);
  return { log: localLog, mode: "local" };
}

function saveSingleLocalLog(payload: Omit<WorkoutLog, "id" | "created_at">): WorkoutLog {
  const newLog: WorkoutLog = {
    id: generateUuid(),
    created_at: new Date().toISOString(),
    ...payload,
  };
  const current = readLocalLogs();
  writeLocalLogs([newLog, ...current]);
  return newLog;
}

export async function updateWorkoutLog(
  id: string,
  updates: Partial<Pick<WorkoutLog, "exercise_name" | "weight_kg" | "reps" | "sets" | "memo">>
): Promise<{ log?: WorkoutLog; mode: "supabase" | "local"; error?: string }> {
  const cleaned = {
    ...(updates.exercise_name !== undefined ? { exercise_name: updates.exercise_name.trim() || "운동 기록" } : {}),
    ...(updates.weight_kg !== undefined ? { weight_kg: Math.max(0, Number(updates.weight_kg) || 0) } : {}),
    ...(updates.reps !== undefined ? { reps: Math.max(1, Math.round(Number(updates.reps) || 1)) } : {}),
    ...(updates.sets !== undefined ? { sets: Math.max(1, Math.round(Number(updates.sets) || 1)) } : {}),
    ...(updates.memo !== undefined ? { memo: updates.memo?.trim() || null } : {}),
  };

  const client = getSupabaseClient();
  if (client) {
    try {
      const { data, error } = await client
        .from("workout_logs")
        .update(cleaned)
        .eq("id", id)
        .select("id, created_at, exercise_name, weight_kg, reps, sets, raw_input, memo")
        .single();

      if (!error && data) {
        return { log: normalizeRow(data as Record<string, unknown>), mode: "supabase" };
      }
      return { mode: "supabase", error: error?.message || "수정에 실패했습니다." };
    } catch (err) {
      return { mode: "supabase", error: err instanceof Error ? err.message : "네트워크 오류" };
    }
  }

  const current = readLocalLogs();
  let updatedItem: WorkoutLog | undefined;
  const next = current.map((item) => {
    if (item.id === id) {
      updatedItem = { ...item, ...cleaned };
      return updatedItem;
    }
    return item;
  });
  writeLocalLogs(next);
  return { log: updatedItem, mode: "local" };
}

export async function deleteWorkoutLog(
  id: string
): Promise<{ ok: boolean; mode: "supabase" | "local"; error?: string }> {
  const client = getSupabaseClient();
  if (client) {
    try {
      const { error } = await client.from("workout_logs").delete().eq("id", id);
      if (!error) {
        return { ok: true, mode: "supabase" };
      }
      return { ok: false, mode: "supabase", error: error.message };
    } catch (err) {
      return { ok: false, mode: "supabase", error: err instanceof Error ? err.message : "네트워크 오류" };
    }
  }

  const current = readLocalLogs();
  writeLocalLogs(current.filter((item) => item.id !== id));
  return { ok: true, mode: "local" };
}

export async function testSupabaseConnection(
  config: SupabaseConfig
): Promise<{ ok: boolean; message: string }> {
  try {
    const testClient = createClient(config.url.trim(), config.anonKey.trim(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await testClient.from("workout_logs").select("id").limit(1);
    if (error) {
      return {
        ok: false,
        message: `연결 오류: ${error.message}`,
      };
    }
    return {
      ok: true,
      message: "workout_logs 테이블과 정상 연결되었습니다.",
    };
  } catch (err) {
    return {
      ok: false,
      message: `연결할 수 없습니다: ${err instanceof Error ? err.message : "URL/키 형식 확인 필요"}`,
    };
  }
}

export function subscribeToWorkoutLogs(onChange: () => void): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};

  let channel: RealtimeChannel | null = null;
  try {
    channel = client
      .channel("workout_logs_realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "workout_logs" },
        () => {
          onChange();
        }
      )
      .subscribe();
  } catch {
    return () => {};
  }

  return () => {
    if (channel) {
      client.removeChannel(channel).catch(() => {});
    }
  };
}

export function clearLocalWorkouts(): void {
  localStorage.removeItem(LOCAL_LOGS_KEY);
}

export async function seedSampleWorkouts(): Promise<WorkoutLog[]> {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const samples: Array<Omit<WorkoutLog, "id">> = [
    {
      created_at: new Date(now - 6 * day).toISOString(),
      exercise_name: "랫풀다운",
      weight_kg: 35,
      reps: 12,
      sets: 3,
      raw_input: "랫풀다운 35 12 3세트",
      memo: "그립 넓게",
    },
    {
      created_at: new Date(now - 6 * day + 600_000).toISOString(),
      exercise_name: "레그 프레스",
      weight_kg: 90,
      reps: 12,
      sets: 4,
      raw_input: "레그프레스 90 12 4세트",
      memo: null,
    },
    {
      created_at: new Date(now - 4 * day).toISOString(),
      exercise_name: "체스트 프레스",
      weight_kg: 35,
      reps: 10,
      sets: 3,
      raw_input: "체스트프레스 35kg 10회 3세트",
      memo: "마지막 세트 힘듦",
    },
    {
      created_at: new Date(now - 3 * day).toISOString(),
      exercise_name: "랫풀다운",
      weight_kg: 40,
      reps: 12,
      sets: 3,
      raw_input: "랫풀다운 40 12 3세트",
      memo: null,
    },
    {
      created_at: new Date(now - 2 * day).toISOString(),
      exercise_name: "레그 프레스",
      weight_kg: 100,
      reps: 12,
      sets: 4,
      raw_input: "레그프레스 100 12 4세트",
      memo: "무릎 안정적",
    },
    {
      created_at: new Date(now - 1 * day).toISOString(),
      exercise_name: "체스트 프레스",
      weight_kg: 35,
      reps: 10,
      sets: 3,
      raw_input: "체스트프레스 35 10 3세트",
      memo: "무게 유지",
    },
  ];

  const client = getSupabaseClient();
  if (client) {
    const { data } = await client
      .from("workout_logs")
      .insert(samples)
      .select("id, created_at, exercise_name, weight_kg, reps, sets, raw_input, memo");
    if (data) {
      return data.map((row) => normalizeRow(row as Record<string, unknown>));
    }
  }

  const withIds: WorkoutLog[] = samples.map((s) => ({ ...s, id: generateUuid() }));
  const current = readLocalLogs();
  const merged = [...withIds, ...current].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  writeLocalLogs(merged);
  return merged;
}
