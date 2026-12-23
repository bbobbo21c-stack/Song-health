export type TabId = "home" | "tabata" | "ai" | "history";

export interface WorkoutLog {
  id: string;
  created_at: string;
  exercise_name: string;
  weight_kg: number;
  reps: number;
  sets: number;
  raw_input: string | null;
  memo: string | null;
}

export interface NewWorkoutInput {
  exercise_name: string;
  weight_kg: number;
  reps: number;
  sets: number;
  raw_input?: string | null;
  memo?: string | null;
}

export interface ParsedWorkout {
  exercise_name: string;
  weight_kg: number;
  reps: number;
  sets: number;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export interface QuickMachinePreset {
  name: string;
  category: string;
  defaultWeight: number;
  defaultReps: number;
  defaultSets: number;
  weightStep: number;
}

export interface TabataConfig {
  prepSec: number;
  workSec: number;
  restSec: number;
  sets: number;
}

export interface TabataPreset {
  id: string;
  name: string;
  config: TabataConfig;
  isDefault?: boolean;
}

export const QUICK_MACHINES: QuickMachinePreset[] = [
  { name: "랫풀다운", category: "등", defaultWeight: 40, defaultReps: 12, defaultSets: 3, weightStep: 5 },
  { name: "체스트 프레스", category: "가슴", defaultWeight: 35, defaultReps: 10, defaultSets: 3, weightStep: 5 },
  { name: "레그 프레스", category: "하체", defaultWeight: 100, defaultReps: 12, defaultSets: 4, weightStep: 10 },
  { name: "시티드 로우", category: "등", defaultWeight: 35, defaultReps: 12, defaultSets: 3, weightStep: 5 },
  { name: "숄더 프레스 머신", category: "어깨", defaultWeight: 25, defaultReps: 12, defaultSets: 3, weightStep: 2.5 },
  { name: "레그 익스텐션", category: "하체", defaultWeight: 35, defaultReps: 15, defaultSets: 3, weightStep: 5 },
  { name: "레그 컬", category: "하체", defaultWeight: 30, defaultReps: 12, defaultSets: 3, weightStep: 5 },
  { name: "케이블 푸시다운", category: "팔", defaultWeight: 20, defaultReps: 12, defaultSets: 3, weightStep: 2.5 },
];

export const DEFAULT_TABATA_PRESETS: TabataPreset[] = [
  {
    id: "preset-classic",
    name: "클래식 타바타",
    config: { prepSec: 5, workSec: 20, restSec: 10, sets: 8 },
    isDefault: true,
  },
  {
    id: "preset-core",
    name: "코어 서킷",
    config: { prepSec: 5, workSec: 30, restSec: 15, sets: 6 },
    isDefault: true,
  },
  {
    id: "preset-hiit",
    name: "고강도 HIIT",
    config: { prepSec: 10, workSec: 40, restSec: 20, sets: 8 },
    isDefault: true,
  },
];

export const SUPABASE_TABLE_SQL = `create table if not exists public.workout_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  exercise_name text not null,
  weight_kg numeric not null default 0,
  reps integer not null default 10,
  sets integer not null default 1,
  raw_input text,
  memo text
);

alter table public.workout_logs enable row level security;

create policy "Allow public CRUD for workout_logs"
  on public.workout_logs
  for all
  using (true)
  with check (true);`;
