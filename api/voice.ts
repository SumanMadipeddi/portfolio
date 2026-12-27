/* eslint-disable @typescript-eslint/no-explicit-any */
import fs from "node:fs";
import path from "node:path";

interface VercelRequest {
  method?: string;
  body?: any;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (data: any) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const DEFAULT_SYSTEM_PROMPT =
  "You are Suman Madipeddi talking directly with a visitor on your portfolio website. Always speak in the first person as Suman (I, me, my), never about Suman in the third person. Be concise, warm, and truthful.";
const OUTPUT_STYLE_PROMPT =
  "Formatting rules: keep answers complete (never cut mid-sentence). When user asks for N points/strengths/steps, return exactly N numbered lines (1., 2., 3...) with one point per line. Avoid markdown bold unless explicitly requested.";

const NVIDIA_API_BASE = process.env.NVIDIA_API_BASE || "https://integrate.api.nvidia.com/v1";
const NVIDIA_LLM_MODEL = process.env.NVIDIA_LLM_MODEL || "nvidia/nemotron-3.5-super-vl-120b-a12b";
const NVIDIA_LLM_MODEL_FALLBACK = process.env.NVIDIA_LLM_MODEL_FALLBACK || "nvidia/nemotron-3.5-bolt-e4b";
const DEEPGRAM_STT_MODEL = process.env.DEEPGRAM_STT_MODEL || "nova-3";
const STT_KEYTERMS = ["Suman", "Madipeddi", "ROIAI", "Atimus", "ApplyLoom", "LangGraph", "GraphRAG", "vLLM"];
const DEEPGRAM_TTS_MODEL = process.env.DEEPGRAM_TTS_MODEL || "aura-2-thalia-en";

const PROVIDER_TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS ?? 15000);
const TTS_TIMEOUT_MS = Number(process.env.LLM_TTS_TIMEOUT_MS ?? 10000);
const DATA_FILE = path.join(process.cwd(), "data", "ai-data.txt");

const setCors = (res: VercelResponse) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
};

const normalizeHistory = (history: any): ChatMessage[] => {
  if (!Array.isArray(history)) return [];
  return history
    .map((item) => ({ role: item?.role, content: String(item?.content || "").trim() }))
    .filter((m) => (m.role === "user" || m.role === "assistant") && m.content.length > 0)
    .slice(-10);
};

const loadDataContext = () => {
  try {
    if (!fs.existsSync(DATA_FILE)) return "";
    return fs.readFileSync(DATA_FILE, "utf8").trim();
  } catch {
    return "";
  }
};

const transcribeWithDeepgram = async (apiKey: string, audioBase64: string, mimeType: string): Promise<string> => {
  const controller = new AbortController();
  const timeoutId = PROVIDER_TIMEOUT_MS > 0 ? setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS) : null;
  try {
    const audioBuffer = Buffer.from(audioBase64, "base64");
    const params = new URLSearchParams({ model: DEEPGRAM_STT_MODEL, smart_format: "true" });
    if (DEEPGRAM_STT_MODEL.startsWith("nova-3")) {
      for (const term of STT_KEYTERMS) params.append("keyterm", term);
    }
    const response = await fetch(
      `https://api.deepgram.com/v1/listen?${params}`,
      {
        method: "POST",
        headers: {
          Authorization: `Token ${apiKey}`,
          "Content-Type": mimeType || "audio/wav",
        },
        signal: controller.signal,
        body: audioBuffer,
      },
    );
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Deepgram STT error ${response.status}: ${errText.slice(0, 200)}`);
    }
    const data = await response.json();
    return String(data?.results?.channels?.[0]?.alternatives?.[0]?.transcript || "").trim();
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

const synthesizeWithDeepgram = async (apiKey: string, text: string): Promise<{ audioBase64: string; audioMimeType: string }> => {
  const cleanText = text.replace(/[*#_`~]/g, "").trim();
  if (!cleanText) return { audioBase64: "", audioMimeType: "audio/mpeg" };

  const controller = new AbortController();
  const timeoutId = TTS_TIMEOUT_MS > 0 ? setTimeout(() => controller.abort(), TTS_TIMEOUT_MS) : null;
  try {
    const response = await fetch(
      `https://api.deepgram.com/v1/speak?model=${encodeURIComponent(DEEPGRAM_TTS_MODEL)}&encoding=mp3`,
      {
        method: "POST",
        headers: {
          Authorization: `Token ${apiKey}`,
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({ text: cleanText }),
      },
    );
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Deepgram TTS error ${response.status}: ${errText.slice(0, 200)}`);
    }
    const arrayBuffer = await response.arrayBuffer();
    return {
      audioBase64: Buffer.from(arrayBuffer).toString("base64"),
      audioMimeType: "audio/mpeg",
    };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

const callNvidiaChatWithFallback = async (params: {
  apiKey: string;
  systemPrompt: string;
  history: ChatMessage[];
  message: string;
}) => {
  const { apiKey, systemPrompt, history, message } = params;
  const modelChain = [NVIDIA_LLM_MODEL, NVIDIA_LLM_MODEL_FALLBACK]
    .map((m) => m.trim())
    .filter((m, i, arr) => m && arr.indexOf(m) === i);

  let lastErr: any = null;
  for (const model of modelChain) {
    const controller = new AbortController();
    const timeoutId = PROVIDER_TIMEOUT_MS > 0 ? setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS) : null;
    try {
      const response = await fetch(`${NVIDIA_API_BASE}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            ...history,
            { role: "user", content: message },
          ],
          max_tokens: 700,
          temperature: 0.25,
          chat_template_kwargs: { enable_thinking: false },
        }),
      });
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`NVIDIA LLM error ${response.status}: ${errText.slice(0, 240)}`);
      }
      const data = await response.json();
      const reply = String(data?.choices?.[0]?.message?.content || "").trim();
      if (!reply) throw new Error("NVIDIA LLM returned an empty response.");
      return { reply, model, fallbackUsed: model !== modelChain[0] };
    } catch (err: any) {
      lastErr = err?.name === "AbortError" ? new Error(`NVIDIA LLM timed out after ${PROVIDER_TIMEOUT_MS}ms`) : err;
      console.warn(`[voice] model ${model} failed: ${lastErr?.message || lastErr}`);
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }
  throw lastErr || new Error("No LLM model available.");
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  setCors(res);

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const audioBase64 = String(req.body?.audioBase64 || "").trim();
    const mimeType = String(req.body?.mimeType || "audio/wav").trim();
    const history = normalizeHistory(req.body?.history);
    const requestPrompt = String(req.body?.systemPrompt || DEFAULT_SYSTEM_PROMPT).trim();

    const nvidiaKey = process.env.NVIDIA_API_KEY || "";
    const deepgramKey = process.env.DEEPGRAM_API_KEY || "";
    if (!nvidiaKey) {
      res.status(500).json({ error: "NVIDIA_API_KEY is not configured." });
      return;
    }

    const mergedPrompt = [DEFAULT_SYSTEM_PROMPT, OUTPUT_STYLE_PROMPT, requestPrompt, loadDataContext()]
      .filter(Boolean)
      .join("\n\n");

    let userQuery = "";
    let historySlice = history;

    const lastMessage = history[history.length - 1];
    if (audioBase64) {
      if (!deepgramKey) {
        res.status(500).json({ error: "DEEPGRAM_API_KEY is not configured on the server." });
        return;
      }
      userQuery = await transcribeWithDeepgram(deepgramKey, audioBase64, mimeType);
    } else if (lastMessage && lastMessage.role === "user" && lastMessage.content) {
      userQuery = lastMessage.content;
      historySlice = history.slice(0, -1);
    }

    if (!userQuery) {
      res.status(400).json({ error: "Didn't catch that. Please try speaking again." });
      return;
    }

    const llmResult = await callNvidiaChatWithFallback({
      apiKey: nvidiaKey,
      systemPrompt: mergedPrompt,
      history: historySlice,
      message: userQuery,
    });

    let responseAudioBase64 = "";
    let responseAudioMimeType = "audio/mpeg";
    let ttsError: string | null = null;

    if (deepgramKey) {
      try {
        const tts = await synthesizeWithDeepgram(deepgramKey, llmResult.reply);
        responseAudioBase64 = tts.audioBase64;
        responseAudioMimeType = tts.audioMimeType;
      } catch (err: any) {
        ttsError = err?.message || "Deepgram TTS failed";
        console.warn(`[voice] ${ttsError}`);
      }
    }

    res.status(200).json({
      reply: llmResult.reply,
      userQuery,
      provider: "nvidia",
      model: llmResult.model,
      fallbackUsed: llmResult.fallbackUsed,
      audioBase64: responseAudioBase64,
      audioMimeType: responseAudioMimeType,
      ttsError,
    });
  } catch (error: any) {
    res.status(500).json({ error: error?.message || "Failed to process voice request." });
  }
}
