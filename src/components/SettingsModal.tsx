import React, { useEffect, useState } from "react";
import { Check, ClipboardCopy, Database, Loader2, X } from "lucide-react";
import { SUPABASE_TABLE_SQL } from "../types/workout";
import {
  clearLocalWorkouts,
  getSavedSupabaseConfig,
  saveSupabaseConfig,
  seedSampleWorkouts,
  testSupabaseConnection,
} from "../services/workoutStore";

interface SettingsModalProps {
  open: boolean;
  storageMode: "supabase" | "local";
  onClose: () => void;
  onConfigChanged: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  storageMode,
  onClose,
  onConfigChanged,
  onToast,
}) => {
  const [url, setUrl] = useState("");
  const [anonKey, setAnonKey] = useState("");
  const [testing, setTesting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [showSql, setShowSql] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [seeding, setSeeding] = useState(false);

  useEffect(() => {
    if (!open) return;
    const saved = getSavedSupabaseConfig();
    setUrl(saved?.url ?? "");
    setAnonKey(saved?.anonKey ?? "");
    setStatusMessage(null);
    setConfirmClear(false);
  }, [open]);

  if (!open) return null;

  const handleSaveAndTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = url.trim();
    const trimmedKey = anonKey.trim();

    if (!trimmedUrl || !trimmedKey) {
      setStatusMessage({ ok: false, text: "Supabase URL과 Anon Key를 모두 입력해 주세요." });
      return;
    }

    setTesting(true);
    setStatusMessage(null);
    try {
      const result = await testSupabaseConnection({ url: trimmedUrl, anonKey: trimmedKey });
      if (result.ok) {
        saveSupabaseConfig({ url: trimmedUrl, anonKey: trimmedKey });
        await onConfigChanged();
        setStatusMessage({ ok: true, text: result.message });
        onToast("Supabase 실시간 동기화가 연결되었습니다.");
      } else {
        setStatusMessage({ ok: false, text: result.message });
      }
    } finally {
      setTesting(false);
    }
  };

  const handleSwitchLocal = async () => {
    saveSupabaseConfig(null);
    setUrl("");
    setAnonKey("");
    setStatusMessage({ ok: true, text: "LocalStorage 임시 모드로 전환되었습니다." });
    await onConfigChanged();
    onToast("로컬 저장소 모드로 전환했습니다.");
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_TABLE_SQL);
      setCopiedSql(true);
      onToast("workout_logs SQL을 복사했습니다.");
      window.setTimeout(() => setCopiedSql(false), 1800);
    } catch {
      onToast("SQL 텍스트를 직접 선택해서 복사해 주세요.");
    }
  };

  const handleSeedSamples = async () => {
    if (seeding) return;
    setSeeding(true);
    try {
      await seedSampleWorkouts();
      await onConfigChanged();
      onToast("최근 6일 샘플 운동 기록 6건을 추가했습니다.");
      onClose();
    } finally {
      setSeeding(false);
    }
  };

  const handleClearLocal = async () => {
    clearLocalWorkouts();
    setConfirmClear(false);
    await onConfigChanged();
    onToast("로컬 임시 기록을 초기화했습니다.");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="데이터 및 Supabase 설정"
    >
      <div
        className="w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#14181F] border-t sm:border border-black/10 dark:border-white/[0.08] p-5 pb-8 sm:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/15 mx-auto mb-4 sm:hidden" />

        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-[#111827] dark:text-[#C8FF2E]" />
            <h3 className="text-lg font-bold text-[#111827] dark:text-[#F5F7FA]">
              Supabase 연동 설정
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="설정 닫기"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#64748B] dark:text-[#8B95A5] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[#64748B] dark:text-[#8B95A5] mb-4">
          현재 모드:{" "}
          <strong className="text-[#111827] dark:text-[#F5F7FA]">
            {storageMode === "supabase" ? "Supabase 실시간 연동" : "LocalStorage 임시 모드"}
          </strong>
          . 환경변수(VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) 또는 아래 입력값으로{" "}
          <code className="font-mono text-[11px]">workout_logs</code> 테이블과 실시간 동기화됩니다.
        </p>

        <form onSubmit={handleSaveAndTest} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#64748B] dark:text-[#8B95A5] mb-1.5">
              Supabase Project URL
            </label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://your-project.supabase.co"
              className="w-full h-11 px-3.5 rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] border border-black/10 dark:border-white/[0.08] text-sm text-[#111827] dark:text-[#F5F7FA] focus:outline-none focus:ring-2 focus:ring-[#C8FF2E]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#64748B] dark:text-[#8B95A5] mb-1.5">
              Supabase Anon Key
            </label>
            <input
              type="password"
              value={anonKey}
              onChange={(e) => setAnonKey(e.target.value)}
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
              className="w-full h-11 px-3.5 rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] border border-black/10 dark:border-white/[0.08] text-sm text-[#111827] dark:text-[#F5F7FA] focus:outline-none focus:ring-2 focus:ring-[#C8FF2E]"
            />
          </div>

          {statusMessage && (
            <p
              className={`text-xs font-medium ${
                statusMessage.ok ? "text-emerald-600 dark:text-[#C8FF2E]" : "text-[#FF5C35]"
              }`}
            >
              {statusMessage.text}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="submit"
              disabled={testing}
              className="flex-1 h-12 rounded-2xl bg-[#111827] dark:bg-[#C8FF2E] text-white dark:text-[#0B0D10] font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-50 cursor-pointer"
            >
              {testing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>연결 확인 중...</span>
                </>
              ) : (
                <span>연결 테스트 및 저장</span>
              )}
            </button>
            {storageMode === "supabase" && (
              <button
                type="button"
                onClick={handleSwitchLocal}
                className="h-12 px-4 rounded-2xl bg-[#EDF0F4] dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] font-semibold text-xs whitespace-nowrap active:scale-[0.98] transition-transform cursor-pointer"
              >
                로컬 전환
              </button>
            )}
          </div>
        </form>

        {/* SQL Schema Helper */}
        <div className="mt-5 pt-4 border-t border-black/[0.07] dark:border-white/[0.08]">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setShowSql((v) => !v)}
              className="text-xs font-semibold text-[#111827] dark:text-[#F5F7FA] underline underline-offset-4 cursor-pointer"
            >
              {showSql ? "테이블 생성 SQL 닫기" : "Supabase 테이블 생성 SQL 보기"}
            </button>

            {showSql && (
              <button
                type="button"
                onClick={handleCopySql}
                className="text-xs font-semibold text-[#64748B] dark:text-[#C8FF2E] flex items-center gap-1 cursor-pointer"
              >
                {copiedSql ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                <span>{copiedSql ? "복사됨" : "SQL 복사"}</span>
              </button>
            )}
          </div>

          {showSql && (
            <pre className="mt-3 p-3.5 rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] text-[11px] leading-relaxed font-mono text-[#111827] dark:text-[#CBD5E1] overflow-x-auto">
              {SUPABASE_TABLE_SQL}
            </pre>
          )}
        </div>

        {/* Utility Actions */}
        <div className="mt-5 pt-4 border-t border-black/[0.07] dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleSeedSamples}
            disabled={seeding}
            className="h-10 px-3.5 rounded-xl bg-[#F4F6F8] dark:bg-[#1B202A] text-xs font-semibold text-[#111827] dark:text-[#F5F7FA] active:scale-95 transition-transform cursor-pointer disabled:opacity-50"
          >
            {seeding ? "추가 중..." : "테스트용 샘플 기록 넣기"}
          </button>

          {storageMode === "local" && (
            confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleClearLocal}
                  className="h-10 px-3 rounded-xl bg-[#FF5C35] text-white text-xs font-bold cursor-pointer"
                >
                  정말 삭제
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="h-10 px-3 rounded-xl bg-[#EDF0F4] dark:bg-[#1B202A] text-xs font-medium text-[#64748B] dark:text-[#8B95A5] cursor-pointer"
                >
                  취소
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="h-10 px-3 rounded-xl text-xs font-medium text-[#FF5C35] hover:bg-[#FF5C35]/10 transition-colors cursor-pointer"
              >
                로컬 기록 초기화
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
};
