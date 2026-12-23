import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === "production";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { "User-Agent": "aistudio-build" },
    },
  });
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

interface WorkoutSummaryInput {
  created_at: string;
  exercise_name: string;
  weight_kg: number;
  reps: number;
  sets: number;
  memo?: string | null;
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  // 1. Parse natural-language workout text into structured JSON
  app.post("/api/parse-workout", async (req, res) => {
    const rawInput = typeof req.body?.rawInput === "string" ? req.body.rawInput.trim() : "";
    if (!rawInput || rawInput.length > 200) {
      res.status(400).json({ error: "운동 입력 텍스트를 올바르게 입력해 주세요." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: "서버 환경변수 GEMINI_API_KEY가 설정되지 않았습니다.",
        detail: "process.env.GEMINI_API_KEY is missing or placeholder",
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction:
          "너는 헬스 운동 기록 파서다. 사용자의 한국어 또는 영어 짧은 운동 메모를 정확한 JSON으로 변환한다.\n" +
          "규칙:\n" +
          "1. exercise_name: 깔끔한 표준 한국어 헬스장 종목명으로 정리한다 (예: '랫풀' -> '랫풀다운', '체프' -> '체스트 프레스', '레그프레스' -> '레그 프레스', '벤치' -> '벤치 프레스', '풀업' -> '풀업').\n" +
          "2. weight_kg: 숫자(소수점 허용). 맨몸 운동이거나 무게 언급이 없으면 0.\n" +
          "3. reps: 정수. 횟수 언급이 없으면 10.\n" +
          "4. sets: 정수. 세트 언급이 없으면 1.\n" +
          "예시: '랫풀다운 40 12 3세트' -> {\"exercise_name\":\"랫풀다운\",\"weight_kg\":40,\"reps\":12,\"sets\":3}\n" +
          "예시: '체스트프레스 35kg 10회' -> {\"exercise_name\":\"체스트 프레스\",\"weight_kg\":35,\"reps\":10,\"sets\":1}",
        input: rawInput,
        generation_config: { thinking_level: "minimal" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              exercise_name: { type: "string", description: "정리된 한국어 운동 종목명" },
              weight_kg: { type: "number", description: "무게(kg)" },
              reps: { type: "integer", description: "반복 횟수" },
              sets: { type: "integer", description: "세트 수" },
            },
            required: ["exercise_name", "weight_kg", "reps", "sets"],
          },
        },
        store: false,
      });

      const text = interaction.output_text?.trim();
      if (!text) {
        res.status(502).json({ error: "파싱 결과가 비어 있습니다.", detail: "Empty output_text from Gemini" });
        return;
      }

      const parsed = JSON.parse(text);
      const exercise_name =
        typeof parsed.exercise_name === "string" && parsed.exercise_name.trim()
          ? parsed.exercise_name.trim()
          : rawInput;
      const weight_kg = Math.max(0, Number(parsed.weight_kg) || 0);
      const reps = Math.max(1, Math.round(Number(parsed.reps) || 10));
      const sets = Math.max(1, Math.round(Number(parsed.sets) || 1));

      res.json({
        parsed: { exercise_name, weight_kg, reps, sets },
        source: "gemini",
      });
    } catch (err) {
      console.error("[/api/parse-workout] error:", err);
      const { status, message, detail } = getFriendlyGeminiError(err);
      res.status(status).json({ error: message, detail });
    }
  });

  // 2. Analyze recent workout history & plateaus
  app.post("/api/analyze-workouts", async (req, res) => {
    const logs = Array.isArray(req.body?.logs) ? (req.body.logs as WorkoutSummaryInput[]) : [];
    if (logs.length === 0) {
      res.status(400).json({ error: "분석할 운동 기록이 없습니다." });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: "서버 환경변수 GEMINI_API_KEY가 설정되지 않았습니다.",
        detail: "process.env.GEMINI_API_KEY is missing or placeholder",
      });
      return;
    }

    try {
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

      res.json({ content });
    } catch (err) {
      console.error("[/api/analyze-workouts] error:", err);
      const { status, message, detail } = getFriendlyGeminiError(err);
      res.status(status).json({ error: message, detail });
    }
  });

  // Vite dev middleware or static dist serving
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
