import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const envPath = path.join(rootDir, ".env");
const aiDataPath = path.join(rootDir, "data", "ai-data.txt");

const loadEnvFromFile = () => {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
};

const json = (res, status, payload) => {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(payload));
};

const readBody = (req) =>
  new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 10_000_000) {
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });

const normalizeHistory = (history, maxItems = 16) => {
  if (!Array.isArray(history)) return [];
  return history
    .map((item) => ({
      role: item?.role,
      content: String(item?.content || "").trim(),
    }))
    .filter((m) => (m.role === "user" || m.role === "assistant") && m.content)
    .slice(-maxItems);
};

const loadDataContext = () => {
  try {
    if (!fs.existsSync(aiDataPath)) return "";
    return fs.readFileSync(aiDataPath, "utf8").trim();
  } catch {
    return "";
  }
};

const DEFAULT_SYSTEM_PROMPT =
  "You are Suman Madipeddi talking directly with a visitor on your portfolio website. Always speak in the first person as Suman (I, me, my), never about Suman in the third person. Be concise, warm, and truthful.";
const OUTPUT_STYLE_PROMPT =
  "Formatting rules: keep answers complete (never cut mid-sentence). When user asks for N points/strengths/steps, return exactly N numbered lines (1., 2., 3...) with one point per line. Avoid markdown bold unless explicitly requested.";
const PROVIDER_TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS ?? 15000);
const TTS_TIMEOUT_MS = Number(process.env.LLM_TTS_TIMEOUT_MS ?? 10000);

const NVIDIA_API_BASE = process.env.NVIDIA_API_BASE || "https://integrate.api.nvidia.com/v1";
const NVIDIA_LLM_MODEL = process.env.NVIDIA_LLM_MODEL || "nvidia/nemotron-3.5-super-vl-120b-a12b";
const NVIDIA_LLM_MODEL_FALLBACK = process.env.NVIDIA_LLM_MODEL_FALLBACK || "nvidia/nemotron-3.5-bolt-e4b";
const DEEPGRAM_STT_MODEL = process.env.DEEPGRAM_STT_MODEL || "nova-3";
const DEEPGRAM_TTS_MODEL = process.env.DEEPGRAM_TTS_MODEL || "aura-2-thalia-en";
const STT_KEYTERMS = ["Suman", "Madipeddi", "ROIAI", "Atimus", "ApplyLoom", "LangGraph", "GraphRAG", "vLLM"];
const MAX_STT_AUDIO_BYTES = 2 * 1024 * 1024;

const transcribeWithDeepgram = async (apiKey, audioBase64, mimeType, timeoutMs) => {
  const params = new URLSearchParams({ model: DEEPGRAM_STT_MODEL, smart_format: "true" });
  if (DEEPGRAM_STT_MODEL.startsWith("nova-3")) {
    for (const term of STT_KEYTERMS) params.append("keyterm", term);
  }
  const audio = Buffer.from(audioBase64, "base64");
  const controller = new AbortController();
  const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const sttRes = await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
      method: "POST",
      headers: { Authorization: `Token ${apiKey}`, "Content-Type": mimeType || "audio/wav" },
      signal: controller.signal,
      body: audio,
    });
    if (!sttRes.ok) {
      const errText = await sttRes.text();
      throw new Error(`Deepgram STT error ${sttRes.status}: ${errText.slice(0, 200)}`);
    }
    const sttData = await sttRes.json();
    const transcript = String(sttData?.results?.channels?.[0]?.alternatives?.[0]?.transcript || "").trim();
    if (!transcript) {
      console.warn(
        `[stt] Deepgram returned empty transcript | audioBytes=${audio.length} | mimeType=${mimeType} | request_id=${sttData?.metadata?.request_id || "n/a"} | duration=${sttData?.metadata?.duration ?? "n/a"}`,
      );
    }
    return transcript;
  } catch (err) {
    if (err?.name === "AbortError") throw new Error(`Deepgram STT timed out after ${timeoutMs}ms`);
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
};

const callNvidiaChat = async ({ apiKey, model, systemPrompt, history, message }) => {
  const controller = new AbortController();
  const timeoutId = PROVIDER_TIMEOUT_MS > 0 ? setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS) : null;
  const messages = [
    { role: "system", content: systemPrompt },
    ...history,
    { role: "user", content: message },
  ];

  let response;
  try {
    response = await fetch(
      `${NVIDIA_API_BASE}/chat/completions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages,
          max_tokens: 700,
          temperature: 0.25,
          chat_template_kwargs: { enable_thinking: false },
        }),
      },
    );
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(`NVIDIA LLM timed out after ${PROVIDER_TIMEOUT_MS}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`NVIDIA LLM error ${response.status}: ${body.slice(0, 240)}`);
  }

  const data = await response.json();
  const choice = data?.choices?.[0];
  const reply = choice?.message?.content?.trim();
  if (!reply) throw new Error(`NVIDIA LLM returned an empty response (finish_reason=${choice?.finish_reason || "unknown"}).`);
  return { reply, provider: "nvidia", model };
};

loadEnvFromFile();
const port = Number(process.env.LOCAL_API_PORT || 3001);

const server = http.createServer(async (req, res) => {
  if (!req.url) return json(res, 404, { error: "Not found" });

  if (req.method === "OPTIONS") {
    res.writeHead(200, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  try {
    if (req.url === "/api/debug" && req.method === "GET") {
      return json(res, 200, {
        success: true,
        runtime: "local-api-server",
        now: new Date().toISOString(),
        env: {
          nodeEnv: process.env.NODE_ENV || "development",
          hasNvidiaKey: Boolean(process.env.NVIDIA_API_KEY),
          hasDeepgramKey: Boolean(process.env.DEEPGRAM_API_KEY),
          nvidiaApiBase: NVIDIA_API_BASE,
          nvidiaLlmModel: NVIDIA_LLM_MODEL,
          nvidiaLlmModelFallback: NVIDIA_LLM_MODEL_FALLBACK,
          deepgramSttModel: DEEPGRAM_STT_MODEL,
          deepgramTtsModel: DEEPGRAM_TTS_MODEL,
          llmTimeoutMs: process.env.LLM_TIMEOUT_MS || "default",
          llmTtsTimeoutMs: process.env.LLM_TTS_TIMEOUT_MS || "default",
          hasAdminPasscode: Boolean(process.env.ADMIN_PASSCODE),
          hasJsonbinKey: Boolean(process.env.JSONBIN_API_KEY),
          hasEmailJsService: Boolean(process.env.VITE_EMAILJS_SERVICE_ID),
          hasEmailJsTemplate: Boolean(process.env.VITE_EMAILJS_TEMPLATE_ID),
          hasEmailJsPublicKey: Boolean(process.env.VITE_EMAILJS_PUBLIC_KEY),
        },
      });
    }

    if (req.url === "/api/transcribe" && req.method === "POST") {
      const deepgramKey = process.env.DEEPGRAM_API_KEY || "";
      if (!deepgramKey) return json(res, 500, { error: "DEEPGRAM_API_KEY is not configured on the server." });
      const body = await readBody(req);
      const audioBase64 = String(body?.audioBase64 || "").trim();
      if (!audioBase64) return json(res, 400, { error: "audioBase64 is required." });
      if (Buffer.from(audioBase64, "base64").length > MAX_STT_AUDIO_BYTES) return json(res, 413, { error: "Audio is too long." });
      try {
        const transcript = await transcribeWithDeepgram(deepgramKey, audioBase64, String(body?.mimeType || "audio/wav"), 8000);
        return json(res, 200, { transcript });
      } catch (err) {
        return json(res, 502, { error: err?.message || "Transcription failed." });
      }
    }

    if (req.url === "/api/chat" && req.method === "POST") {
      const body = await readBody(req);
      const message = String(body?.message || "").trim();
      if (!message) return json(res, 400, { error: "Message is required." });

      const history = normalizeHistory(body?.history, 16);
      const requestPrompt = String(body?.systemPrompt || DEFAULT_SYSTEM_PROMPT).trim();
      const mergedPrompt = [DEFAULT_SYSTEM_PROMPT, OUTPUT_STYLE_PROMPT, requestPrompt, loadDataContext()].filter(Boolean).join("\n\n");

      const nvidiaKey = process.env.NVIDIA_API_KEY || "";

      if (!nvidiaKey) {
        return json(res, 500, {
          error: "No NVIDIA API key configured. Add NVIDIA_API_KEY in .env.",
        });
      }
      const modelChain = [NVIDIA_LLM_MODEL, NVIDIA_LLM_MODEL_FALLBACK]
        .map((m) => m.trim())
        .filter((m, i, arr) => m && arr.indexOf(m) === i);
      let lastError = null;
      for (const model of modelChain) {
        try {
          const result = await callNvidiaChat({ apiKey: nvidiaKey, model, systemPrompt: mergedPrompt, history, message });
          return json(res, 200, { ...result, fallbackUsed: model !== modelChain[0] });
        } catch (err) {
          lastError = err;
          console.warn(`[chat] model ${model} failed: ${err?.message || err}`);
        }
      }
      throw lastError || new Error("No LLM model available.");
    }

    if (req.url === "/api/voice" && req.method === "POST") {
      const body = await readBody(req);
      const audioBase64 = String(body?.audioBase64 || "").trim();
      const mimeType = String(body?.mimeType || "audio/wav").trim();

      const nvidiaKey = process.env.NVIDIA_API_KEY || "";
      const deepgramKey = process.env.DEEPGRAM_API_KEY || "";
      if (!nvidiaKey) return json(res, 500, { error: "NVIDIA_API_KEY is not configured." });

      const history = normalizeHistory(body?.history, 10);
      const requestPrompt = String(body?.systemPrompt || DEFAULT_SYSTEM_PROMPT).trim();
      const mergedPrompt = [DEFAULT_SYSTEM_PROMPT, OUTPUT_STYLE_PROMPT, requestPrompt, loadDataContext()].filter(Boolean).join("\n\n");

      let userQuery = "";
      let historySlice = history;

      const lastMessage = history[history.length - 1];
      if (audioBase64) {
        if (!deepgramKey) return json(res, 500, { error: "DEEPGRAM_API_KEY is not configured on the server." });
        userQuery = await transcribeWithDeepgram(deepgramKey, audioBase64, mimeType, PROVIDER_TIMEOUT_MS);
      } else if (lastMessage && lastMessage.role === "user" && lastMessage.content) {
        userQuery = lastMessage.content;
        historySlice = history.slice(0, -1);
      }

      if (!userQuery) {
        return json(res, 400, { error: "Didn't catch that. Please try speaking again." });
      }

      const modelChain = [NVIDIA_LLM_MODEL, NVIDIA_LLM_MODEL_FALLBACK]
        .map((m) => m.trim())
        .filter((m, i, arr) => m && arr.indexOf(m) === i);
      let reply = "";
      let usedModel = modelChain[0];
      let lastErr = null;
      for (const model of modelChain) {
        try {
          const result = await callNvidiaChat({
            apiKey: nvidiaKey,
            model,
            systemPrompt: mergedPrompt,
            history: historySlice,
            message: userQuery,
          });
          reply = result.reply;
          usedModel = model;
          break;
        } catch (err) {
          lastErr = err;
          console.warn(`[voice] model ${model} failed: ${err?.message || err}`);
        }
      }
      if (!reply) {
        throw lastErr || new Error("No LLM model available.");
      }

      let responseAudioBase64 = "";
      let responseAudioMimeType = "audio/mpeg";
      let ttsError = null;
      if (deepgramKey) {
        const cleanText = reply.replace(/[*#_`~]/g, "").trim();
        if (cleanText) {
          const ttsController = new AbortController();
          const ttsTimer = TTS_TIMEOUT_MS > 0 ? setTimeout(() => ttsController.abort(), TTS_TIMEOUT_MS) : null;
          try {
            const ttsRes = await fetch(
              `https://api.deepgram.com/v1/speak?model=${encodeURIComponent(DEEPGRAM_TTS_MODEL)}&encoding=mp3`,
              {
                method: "POST",
                headers: {
                  Authorization: `Token ${deepgramKey}`,
                  "Content-Type": "application/json",
                },
                signal: ttsController.signal,
                body: JSON.stringify({ text: cleanText }),
              },
            );
            if (!ttsRes.ok) {
              const errText = await ttsRes.text();
              throw new Error(`Deepgram TTS error ${ttsRes.status}: ${errText.slice(0, 200)}`);
            }
            const buf = await ttsRes.arrayBuffer();
            responseAudioBase64 = Buffer.from(buf).toString("base64");
            responseAudioMimeType = "audio/mpeg";
          } catch (err) {
            ttsError = err?.message || "Deepgram TTS failed";
            console.warn(`[voice] ${ttsError}`);
          } finally {
            if (ttsTimer) clearTimeout(ttsTimer);
          }
        }
      }

      return json(res, 200, {
        reply,
        userQuery,
        provider: "nvidia",
        model: usedModel,
        fallbackUsed: usedModel !== modelChain[0],
        audioBase64: responseAudioBase64,
        audioMimeType: responseAudioMimeType,
        ttsError,
      });
    }

    // Resume routes
    if (req.url === "/api/resume" && req.method === "GET") {
      try {
        const resumeUrl = process.env.LOCAL_RESUME_URL || "https://drive.google.com/uc?export=download&id=16pajWO-QZlmp8CHkFH_c9ce-FbM27hQN";
        return json(res, 200, {
          success: true,
          data: {
            downloadUrl: resumeUrl,
            lastUpdated: new Date().toISOString().split('T')[0],
            filename: "resume_suman_madipeddi.pdf"
          }
        });
      } catch (error) {
        return json(res, 500, { success: false, message: "Failed to fetch resume data.", error: error.message });
      }
    }

    if (req.url === "/api/resume/verify" && req.method === "POST") {
      try {
        const body = await readBody(req);
        const { passcode } = body;
        const adminPasscode = process.env.VITE_ADMIN_PASSCODE || process.env.ADMIN_PASSCODE;

        if (!passcode) {
          return json(res, 400, { success: false, message: "Passcode is required" });
        }

        if (passcode !== adminPasscode) {
          return json(res, 401, { success: false, message: "Invalid passcode. Access denied." });
        }

        return json(res, 200, {
          success: true,
          message: "Passcode verified successfully"
        });
      } catch (error) {
        return json(res, 500, { success: false, message: "Failed to verify passcode" });
      }
    }

    if (req.url === "/api/resume" && req.method === "POST") {
      try {
        const body = await readBody(req);
        const { fileId, passcode } = body;
        const adminPasscode = process.env.VITE_ADMIN_PASSCODE || process.env.ADMIN_PASSCODE;

        if (!passcode || passcode !== adminPasscode) {
          return json(res, 401, { success: false, message: "Invalid passcode. Access denied." });
        }

        if (!fileId) {
          return json(res, 400, { success: false, message: "File ID is required" });
        }

        // Direct update to JSONBin
        const STORAGE_URL = 'https://api.jsonbin.io/v3/b/68c90385d0ea881f407f8393';
        const STORAGE_KEY = process.env.JSONBIN_API_KEY || '$2a$10$yKUUJi95xhXA7hAukjkrCOE2bCBzWf15lXfGE/bz1VW8KrnoeBRDy';

        const updatedData = {
          downloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`,
          lastUpdated: new Date().toISOString().split('T')[0],
          filename: 'resume_suman_madipeddi.pdf',
        };

        const response = await fetch(STORAGE_URL, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Master-Key': STORAGE_KEY,
          },
          body: JSON.stringify(updatedData),
        });

        if (response.ok) {
          process.env.LOCAL_RESUME_URL = updatedData.downloadUrl; // update cache
          return json(res, 200, {
            success: true,
            message: 'Resume updated permanently! Changes are now live for all users across all domains.',
            data: updatedData
          });
        } else {
          return json(res, 500, { success: false, message: "Failed to update JSONBin." });
        }
      } catch (error) {
        return json(res, 500, { success: false, message: "Failed to update resume permanently.", error: error.message });
      }
    }

    if (req.url === "/api/interviews" && (req.method === "GET" || req.method === "POST")) {
      const adminPasscode = process.env.ADMIN_PASSCODE || process.env.VITE_ADMIN_PASSCODE;
      if (!adminPasscode || req.headers["x-admin-passcode"] !== adminPasscode) {
        return json(res, 401, { success: false, message: "Invalid passcode." });
      }
      const key = process.env.JSONBIN_API_KEY;
      if (!key) return json(res, 500, { success: false, message: "JSONBIN_API_KEY is not configured." });

      const binUrl = `https://api.jsonbin.io/v3/b/${process.env.JSONBIN_INTERVIEWS_BIN_ID || "6b30b64b20bef432c7477056"}`;
      const readOverrides = async () => {
        const response = await fetch(`${binUrl}/latest`, { headers: { "X-Master-Key": key, "X-Bin-Meta": "false" } });
        if (!response.ok) throw new Error(`JSONBin read failed: ${response.status}`);
        return (await response.json())?.overrides ?? {};
      };

      if (req.method === "GET") {
        return json(res, 200, { success: true, overrides: await readOverrides() });
      }

      const { id, patch } = await readBody(req);
      if (typeof id !== "string" || !id || typeof patch !== "object" || patch === null) {
        return json(res, 400, { success: false, message: "id and patch are required." });
      }
      const editable = ["outcome", "outcomeAt", "interviewType", "notes", "preparationScore"];
      const clean = Object.fromEntries(Object.entries(patch).filter(([field]) => editable.includes(field)));
      const overrides = await readOverrides();
      overrides[id] = { ...overrides[id], ...clean, updatedAt: new Date().toISOString() };
      const write = await fetch(binUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "X-Master-Key": key },
        body: JSON.stringify({ overrides }),
      });
      if (!write.ok) throw new Error(`JSONBin write failed: ${write.status}`);
      return json(res, 200, { success: true, override: overrides[id] });
    }

    return json(res, 404, { error: "Not found" });
  } catch (error) {
    return json(res, 500, { error: error instanceof Error ? error.message : "Local API server error" });
  }
});

server.listen(port, () => {
  console.log(`[local-api] listening on http://localhost:${port}`);
});
