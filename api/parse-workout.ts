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

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).json({ error: "POST 요청만 허용됩니다." });
    return;
  }

  let body: { rawInput?: unknown } = {};
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body) : ((req.body as { rawInput?: unknown }) ?? {});
  } catch {
    res.status(400).json({ error: "올바른 JSON 요청 본문이 아닙니다." });
    return;
  }

  const rawInput = typeof body.rawInput === "string" ? body.rawInput.trim() : "";
  if (!rawInput || rawInput.length > 200) {
    res.status(400).json({ error: "운동 입력 텍스트를 올바르게 입력해 주세요." });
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

    res.status(200).json({
      parsed: { exercise_name, weight_kg, reps, sets },
      source: "gemini",
    });
  } catch (err) {
    console.error("[api/parse-workout] error:", err);
    const { status, message, detail } = getFriendlyGeminiError(err);
    res.status(status).json({ error: message, detail });
  }
}
