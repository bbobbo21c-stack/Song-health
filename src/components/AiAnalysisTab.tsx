import React, { useMemo, useState } from "react";
import { Check, ClipboardCopy, Loader2, TrendingUp } from "lucide-react";
import type { WorkoutLog } from "../types/workout";
import { formatWeeklyLogsForClipboard } from "../utils/parser";

interface AiAnalysisTabProps {
  logs: WorkoutLog[];
  onToast: (msg: string) => void;
}

interface AnalysisErrorDetail {
  endpoint: string;
  httpStatus: string;
  message: string;
  rawDetail?: string;
  hasViteGeminiKey: boolean;
}

export const AiAnalysisTab: React.FC<AiAnalysisTabProps> = ({ logs, onToast }) => {
  // 1. Plateau & Summary Analysis state
  const [analysisText, setAnalysisText] = useState<string>("");
  const [analysisError, setAnalysisError] = useState<AnalysisErrorDetail | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);

  // 2. Weekly Clipboard Copy state
  const [copiedWeekly, setCopiedWeekly] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const weeklyClipboardText = useMemo(() => formatWeeklyLogsForClipboard(logs), [logs]);

  const handleAnalyze = async () => {
    if (loadingAnalysis) return;
    const endpoint = "POST /api/analyze-workouts (서버 프록시)";
    const hasViteGeminiKey = Boolean(import.meta.env.VITE_GEMINI_API_KEY);

    if (logs.length === 0) {
      setAnalysisError({
        endpoint,
        httpStatus: "요청 전 중단 (400)",
        message: "분석할 운동 기록이 아직 없습니다. 홈 탭에서 먼저 기록을 저장해 주세요.",
        hasViteGeminiKey,
      });
      return;
    }

    setLoadingAnalysis(true);
    setAnalysisError(null);
    try {
      const response = await fetch("/api/analyze-workouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logs: logs.slice(0, 60).map((l) => ({
            created_at: l.created_at,
            exercise_name: l.exercise_name,
            weight_kg: l.weight_kg,
            reps: l.reps,
            sets: l.sets,
            memo: l.memo,
          })),
        }),
      });

      const contentType = response.headers.get("content-type") || "알 수 없음";
      const rawBody = await response.text();
      let data: { content?: string; error?: string; detail?: string } | null = null;
      let parseError = "";
      try {
        data = rawBody ? JSON.parse(rawBody) : null;
      } catch (e) {
        parseError = e instanceof Error ? e.message : String(e);
      }

      if (!response.ok) {
        setAnalysisError({
          endpoint,
          httpStatus: `${response.status}${response.statusText ? ` ${response.statusText}` : ""}`,
          message: data?.error || `HTTP ${response.status} 오류가 반환되었습니다.`,
          rawDetail:
            data?.detail ||
            (rawBody
              ? rawBody.replace(/\s+/g, " ").trim().slice(0, 280)
              : "(응답 본문 없음)"),
          hasViteGeminiKey,
        });
        return;
      }

      if (!data || typeof data.content !== "string") {
        setAnalysisError({
          endpoint,
          httpStatus: `${response.status} (비정상 응답 · Content-Type: ${contentType})`,
          message: parseError
            ? `JSON 파싱 실패: ${parseError}`
            : "응답에 분석 결과(content)가 포함되어 있지 않습니다.",
          rawDetail: rawBody ? rawBody.replace(/\s+/g, " ").trim().slice(0, 280) : "(응답 본문 없음)",
          hasViteGeminiKey,
        });
        return;
      }

      setAnalysisText(data.content);
    } catch (err) {
      const errMsg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      setAnalysisError({
        endpoint,
        httpStatus: "응답 없음 (Fetch 예외)",
        message: errMsg,
        hasViteGeminiKey,
      });
    } finally {
      setLoadingAnalysis(false);
    }
  };

  const handleCopyWeekly = async () => {
    try {
      await navigator.clipboard.writeText(weeklyClipboardText);
      setCopiedWeekly(true);
      onToast("주간 기록을 클립보드에 복사했습니다.");
      window.setTimeout(() => setCopiedWeekly(false), 2000);
    } catch {
      setShowPreview(true);
      onToast("클립보드 자동 복사가 제한되어 미리보기를 열었습니다.");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 px-1">
        <h2 className="text-lg font-bold text-[#111827] dark:text-[#F5F7FA]">
          AI 운동 분석
        </h2>
        <p className="text-xs text-[#64748B] dark:text-[#8B95A5] tabular-nums">
          현재 기록 {logs.length}건 기준 · 버튼을 눌렀을 때만 Gemini를 호출합니다
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        {/* Card 1: Summary & Plateau Analysis */}
        <section className="md:col-span-7 rounded-3xl bg-white dark:bg-[#14181F] border border-black/[0.07] dark:border-white/[0.08] p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-[#111827] dark:text-[#F5F7FA]">
                내 기록 요약·정체 분석
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#8B95A5] mt-1 leading-relaxed">
                최근 볼륨 변화, 상승 중인 종목, 정체된 종목의 다음 무게·횟수 목표를 핵심 불릿으로 정리합니다.
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-[#F4F6F8] dark:bg-[#1B202A] flex items-center justify-center shrink-0 text-[#111827] dark:text-[#C8FF2E]">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={loadingAnalysis}
            className="w-full h-12 rounded-2xl bg-[#111827] dark:bg-[#C8FF2E] text-white dark:text-[#0B0D10] font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
          >
            {loadingAnalysis ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>기록 분석 중...</span>
              </>
            ) : (
              <span>{analysisText ? "다시 분석하기" : "기록 요약·정체 분석 실행"}</span>
            )}
          </button>

          {analysisError && (
            <div
              role="alert"
              className="mt-4 rounded-2xl bg-[#FF5C35]/[0.08] border border-[#FF5C35]/30 p-4 text-xs space-y-1.5 text-[#111827] dark:text-[#F5F7FA]"
            >
              <div className="font-bold text-[#FF5C35]">분석 요청 실패 상세 정보</div>
              <div className="grid grid-cols-1 gap-1 font-mono text-[11px] leading-relaxed break-all">
                <div>
                  <span className="text-[#64748B] dark:text-[#8B95A5]">호출 방식/경로: </span>
                  <span>{analysisError.endpoint}</span>
                </div>
                <div>
                  <span className="text-[#64748B] dark:text-[#8B95A5]">HTTP 상태: </span>
                  <span>{analysisError.httpStatus}</span>
                </div>
                <div>
                  <span className="text-[#64748B] dark:text-[#8B95A5]">응답 에러 메시지: </span>
                  <span>{analysisError.message}</span>
                </div>
                {analysisError.rawDetail && (
                  <div>
                    <span className="text-[#64748B] dark:text-[#8B95A5]">상세 응답: </span>
                    <span>{analysisError.rawDetail}</span>
                  </div>
                )}
                <div>
                  <span className="text-[#64748B] dark:text-[#8B95A5]">VITE_GEMINI_API_KEY 존재 여부: </span>
                  <span>{String(analysisError.hasViteGeminiKey)}</span>
                </div>
              </div>
            </div>
          )}

          {analysisText && (
            <div className="mt-4 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
              <FormattedAiBullets text={analysisText} />
            </div>
          )}
        </section>

        {/* Card 2: Weekly Log Copy */}
        <section className="md:col-span-5 rounded-3xl bg-white dark:bg-[#14181F] border border-black/[0.07] dark:border-white/[0.08] p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-[#111827] dark:text-[#F5F7FA]">
                주간 기록 복사
              </h3>
              <p className="text-xs text-[#64748B] dark:text-[#8B95A5] mt-1 leading-relaxed">
                외부 채팅이나 메모장에 바로 붙여넣기 좋게 최근 7일 운동 기록을 깔끔한 텍스트로 복사합니다.
              </p>
            </div>
            <div className="w-10 h-10 rounded-2xl bg-[#F4F6F8] dark:bg-[#1B202A] flex items-center justify-center shrink-0 text-[#111827] dark:text-[#38BDF8]">
              <ClipboardCopy className="w-5 h-5" />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyWeekly}
              className="flex-1 h-12 px-4 rounded-2xl bg-[#111827] dark:bg-[#C8FF2E] text-white dark:text-[#0B0D10] text-sm font-bold flex items-center justify-center gap-2 whitespace-nowrap active:scale-[0.98] transition-transform cursor-pointer"
            >
              {copiedWeekly ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>복사 완료</span>
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-4 h-4" />
                  <span>주간 기록 복사</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="h-12 px-4 rounded-2xl bg-[#F4F6F8] dark:bg-[#1B202A] text-[#111827] dark:text-[#F5F7FA] text-sm font-semibold whitespace-nowrap active:scale-[0.98] transition-transform cursor-pointer"
            >
              {showPreview ? "닫기" : "미리보기"}
            </button>
          </div>

          {showPreview && (
            <pre className="mt-4 p-4 rounded-2xl bg-[#F4F6F8] dark:bg-[#0B0D10] border border-black/[0.06] dark:border-white/[0.07] text-xs leading-relaxed text-[#111827] dark:text-[#F5F7FA] whitespace-pre-wrap font-mono overflow-x-auto tabular-nums">
              {weeklyClipboardText}
            </pre>
          )}
        </section>
      </div>
    </div>
  );
};

/**
 * Safe structured renderer for AI markdown-style headings & bullets (no raw HTML injection).
 */
const FormattedAiBullets: React.FC<{ text: string }> = ({ text }) => {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const renderInlineBold = (str: string) => {
    const parts = str.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        return (
          <strong key={i} className="font-bold text-[#111827] dark:text-[#F5F7FA]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={i}>{part}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-2 text-sm leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
      {lines.map((line, index) => {
        if (line.startsWith("### ") || line.startsWith("## ") || line.startsWith("# ")) {
          const heading = line.replace(/^#{1,3}\s+/, "");
          return (
            <h4
              key={index}
              className="text-sm font-extrabold text-[#111827] dark:text-[#C8FF2E] pt-2 first:pt-0"
            >
              {heading}
            </h4>
          );
        }

        if (line.startsWith("- ") || line.startsWith("* ") || line.startsWith("• ")) {
          const body = line.replace(/^[-*•]\s+/, "");
          return (
            <div key={index} className="flex items-start gap-2.5 pl-0.5">
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#111827] dark:bg-[#C8FF2E] mt-2 shrink-0"
                aria-hidden="true"
              />
              <span className="tabular-nums">{renderInlineBold(body)}</span>
            </div>
          );
        }

        return (
          <p key={index} className="tabular-nums">
            {renderInlineBold(line)}
          </p>
        );
      })}
    </div>
  );
};
