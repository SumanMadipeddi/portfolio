// Vercel serverless function: per-interview manual updates (outcome, stage, notes) stored in a private JSONBin.

interface VercelRequest {
  method?: string;
  body?: { id?: unknown; patch?: unknown };
  headers: Record<string, string | string[] | undefined>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

const BIN_ID = process.env.JSONBIN_INTERVIEWS_BIN_ID || "6b30b64b20bef432c7477056";
const BIN_URL = `https://api.jsonbin.io/v3/b/${BIN_ID}`;
const EDITABLE_FIELDS = ["outcome", "outcomeAt", "interviewType", "notes", "preparationScore"];

type Overrides = Record<string, Record<string, unknown>>;

async function readOverrides(key: string): Promise<Overrides> {
  const response = await fetch(`${BIN_URL}/latest`, {
    headers: { "X-Master-Key": key, "X-Bin-Meta": "false" },
  });
  if (!response.ok) throw new Error(`JSONBin read failed: ${response.status}`);
  const data = await response.json();
  return data?.overrides ?? {};
}

async function writeOverrides(key: string, overrides: Overrides): Promise<void> {
  const response = await fetch(BIN_URL, {
    method: "PUT",
    headers: { "Content-Type": "application/json", "X-Master-Key": key },
    body: JSON.stringify({ overrides }),
  });
  if (!response.ok) throw new Error(`JSONBin write failed: ${response.status}`);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader("Cache-Control", "no-store");

  const key = process.env.JSONBIN_API_KEY;
  const adminPasscode = process.env.ADMIN_PASSCODE;
  const passcode = req.headers["x-admin-passcode"];
  if (!adminPasscode || passcode !== adminPasscode) {
    return res.status(401).json({ success: false, message: "Invalid passcode." });
  }
  if (!key) {
    return res.status(500).json({ success: false, message: "JSONBIN_API_KEY is not configured." });
  }

  try {
    if (req.method === "GET") {
      return res.status(200).json({ success: true, overrides: await readOverrides(key) });
    }

    if (req.method === "POST") {
      const { id, patch } = req.body ?? {};
      if (typeof id !== "string" || !id || typeof patch !== "object" || patch === null) {
        return res.status(400).json({ success: false, message: "id and patch are required." });
      }
      const clean = Object.fromEntries(Object.entries(patch as object).filter(([field]) => EDITABLE_FIELDS.includes(field)));
      const overrides = await readOverrides(key);
      overrides[id] = { ...overrides[id], ...clean, updatedAt: new Date().toISOString() };
      await writeOverrides(key, overrides);
      return res.status(200).json({ success: true, override: overrides[id] });
    }

    return res.status(405).json({ success: false, message: "Method not allowed" });
  } catch (error) {
    return res.status(502).json({ success: false, message: error instanceof Error ? error.message : "Storage error" });
  }
}
