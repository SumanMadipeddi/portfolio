import type { VercelRequest, VercelResponse } from "@vercel/node";

const DEEPGRAM_STT_MODEL = process.env.DEEPGRAM_STT_MODEL || "nova-3";
const STT_KEYTERMS = ["Suman", "Madipeddi", "ROIAI", "Atimus", "ApplyLoom", "LangGraph", "GraphRAG", "vLLM"];
const STT_TIMEOUT_MS = 8000;
const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

const listenUrl = () => {
  const params = new URLSearchParams({ model: DEEPGRAM_STT_MODEL, smart_format: "true" });
  if (DEEPGRAM_STT_MODEL.startsWith("nova-3")) {
    for (const term of STT_KEYTERMS) params.append("keyterm", term);
  }
  return `https://api.deepgram.com/v1/listen?${params}`;
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const deepgramKey = process.env.DEEPGRAM_API_KEY || "";
  if (!deepgramKey) {
    res.status(500).json({ error: "DEEPGRAM_API_KEY is not configured on the server." });
    return;
  }

  const audioBase64 = String(req.body?.audioBase64 || "").trim();
  const mimeType = String(req.body?.mimeType || "audio/wav").trim();
  if (!audioBase64) {
    res.status(400).json({ error: "audioBase64 is required." });
    return;
  }
  const audio = Buffer.from(audioBase64, "base64");
  if (audio.length > MAX_AUDIO_BYTES) {
    res.status(413).json({ error: "Audio is too long." });
    return;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), STT_TIMEOUT_MS);
  try {
    const response = await fetch(listenUrl(), {
      method: "POST",
      headers: { Authorization: `Token ${deepgramKey}`, "Content-Type": mimeType },
      signal: controller.signal,
      body: audio,
    });
    if (!response.ok) {
      const errText = await response.text();
      res.status(502).json({ error: `Deepgram STT error ${response.status}: ${errText.slice(0, 200)}` });
      return;
    }
    const data = await response.json();
    const transcript = String(data?.results?.channels?.[0]?.alternatives?.[0]?.transcript || "").trim();
    res.status(200).json({ transcript });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "AbortError";
    res.status(502).json({ error: timedOut ? "Deepgram STT timed out." : err instanceof Error ? err.message : "Transcription failed." });
  } finally {
    clearTimeout(timeoutId);
  }
}
