import { GoogleGenAI } from "@google/genai";

interface ServerlessRequest {
  method?: string;
  body?: unknown;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

interface WorkoutSummaryInput {
  created_at: string;
  exercise_name: string;
  weight_kg: number;
  reps: number;
  sets: number;
  memo?: string | null;
}

function getFriendlyGeminiError(err: unknown): { status: number; message: string; detail: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("403") || raw.includes("PERMISSION_DENIED") || raw.includes("API_KEY_INVALID")) {
    return { status: 403, message: "Gemini API 키 설정을 확인해 주세요.", detail: raw };
  }
  if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
    return { status: 429, message: "요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.", detail: raw };
  }
  return { status: 502, message: "AI 응답 처리 중 오류가 발생했습니다.", detail: raw };
}

function formatLogsForPrompt(logs: WorkoutSummaryInput[]): string {
  return logs
    .slice(0, 60)
    .map((l) => {
      const dateStr = (l.created_at || "").slice(0, 10);
      const vol = Math.round((Number(l.weight_kg) || 0) * (Number(l.reps) || 0) * (Number(l.sets) || 1));
      const memoPart = l.memo ? ` (메모: ${l.memo})` : "";
      return `- ${dateStr} | ${l.exercise_name} | ${l.weight_kg}kg × ${l.reps}회 × ${l.sets}세트 (볼륨 ${vol}kg)${memoPart}`;
    })
    .join("\n");
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "POST 요청만 허용됩니다." });
    return;
  }

  let body: { logs?: unknown } = {};
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body) : ((req.body as { logs?: unknown }) ?? {});
  } catch {
    res.status(400).json({ error: "올바른 JSON 요청 본문이 아닙니다." });
    return;
  }

  const logs = Array.isArray(body.logs) ? (body.logs as WorkoutSummaryInput[]) : [];
  if (logs.length === 0) {
    res.status(400).json({ error: "분석할 운동 기록이 없습니다." });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    res.status(503).json({
      error: "서버 환경변수 GEMINI_API_KEY가 설정되지 않았습니다.",
      detail: "Vercel Project Settings > Environment Variables에 GEMINI_API_KEY를 설정한 뒤 재배포해 주세요.",
    });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { "User-Agent": "aistudio-build" },
      },
    });

    const formatted = formatLogsForPrompt(logs);
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "너는 실전 중심의 스트렝스·머신 트레이닝 데이터 분석가다.\n" +
        "말투 원칙:\n" +
        "- 뻔한 응원, 위로, 감탄사('화이팅!', '대단해요!', '꾸준히 하셨네요!')는 일절 쓰지 마라.\n" +
        "- 담백하고 직관적인 한국어 불릿 포인트로 핵심 수치와 실행 목표만 제시하라.\n" +
        "- 아래 3개 섹션 헤더(###)로 구성하라:\n" +
        "  ### 볼륨 및 상승 종목\n" +
        "  ### 정체 구간 및 다음 목표\n" +
        "  ### 다음 세션 실행 포인트\n" +
        "- 데이터가 적으면 없는 사실을 지어내지 말고 현재 기록 기준으로 현실적인 다음 무게(+2.5~5kg) 또는 횟수(+1~2회) 목표를 제시하라.",
      input: `최근 운동 기록(최신순 최대 60건):\n${formatted}\n\n위 기록을 바탕으로 최근 볼륨 변화, 잘 늘고 있는 종목, 정체된 종목과 다음 목표 무게/횟수를 간결하게 정리해줘.`,
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const content = interaction.output_text?.trim();
    if (!content) {
      res.status(502).json({
        error: "분석 결과를 생성하지 못했습니다.",
        detail: "Empty output_text from Gemini",
      });
      return;
    }

    res.status(200).json({ content });
  } catch (err) {
    console.error("[api/analyze-workouts] error:", err);
    const { status, message, detail } = getFriendlyGeminiError(err);
    res.status(status).json({ error: message, detail });
  }
}
