/* eslint-disable @typescript-eslint/no-explicit-any */
interface VercelRequest {
  method?: string;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (data: any) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  if (req.method !== "GET") {
    res.status(405).json({ success: false, message: "Method not allowed" });
    return;
  }

  res.status(200).json({
    success: true,
    runtime: "vercel-serverless",
    now: new Date().toISOString(),
    commit: process.env.VERCEL_GIT_COMMIT_SHA || null,
    branch: process.env.VERCEL_GIT_COMMIT_REF || null,
    env: {
      nodeEnv: process.env.NODE_ENV || null,
      hasNvidiaKey: Boolean(process.env.NVIDIA_API_KEY),
      nvidiaApiBase: process.env.NVIDIA_API_BASE || "https://integrate.api.nvidia.com/v1",
      nvidiaLlmModel: process.env.NVIDIA_LLM_MODEL || "nvidia/nemotron-3.5-super-vl-120b-a12b",
      nvidiaLlmModelFallback: process.env.NVIDIA_LLM_MODEL_FALLBACK || "nvidia/nemotron-3.5-bolt-e4b",
      hasDeepgramKey: Boolean(process.env.DEEPGRAM_API_KEY),
      deepgramSttModel: process.env.DEEPGRAM_STT_MODEL || "nova-3",
      deepgramTtsModel: process.env.DEEPGRAM_TTS_MODEL || "aura-2-thalia-en",
      hasJsonbinKey: Boolean(process.env.JSONBIN_API_KEY),
      llmTimeoutMs: process.env.LLM_TIMEOUT_MS || "default",
      llmTtsTimeoutMs: process.env.LLM_TTS_TIMEOUT_MS || "default",
      hasAdminPasscode: Boolean(process.env.ADMIN_PASSCODE),
    },
  });
}

