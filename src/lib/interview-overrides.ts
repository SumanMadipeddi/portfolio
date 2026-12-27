import { ENV_CONFIG } from "@/config/env";
import { InterviewEvent } from "@/types/interview";

export type InterviewOverride = Partial<
  Pick<InterviewEvent, "outcome" | "outcomeAt" | "interviewType" | "notes" | "preparationScore">
> & { updatedAt?: string };

export type OverrideMap = Record<string, InterviewOverride>;

const CACHE_KEY = "interview_overrides_v1";
export const PASSCODE_KEY = "interviews_passcode";

export function getCachedOverrides(): OverrideMap {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
  } catch {
    return {};
  }
}

function cacheOverrides(overrides: OverrideMap) {
  localStorage.setItem(CACHE_KEY, JSON.stringify(overrides));
}

function authHeaders(): Record<string, string> {
  return { "x-admin-passcode": sessionStorage.getItem(PASSCODE_KEY) || "" };
}

export async function fetchOverrides(): Promise<OverrideMap> {
  const response = await fetch(`${ENV_CONFIG.API_BASE}/interviews`, { headers: authHeaders() });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || "Could not load interview updates");
  const merged = { ...result.overrides, ...pendingOverrides() };
  cacheOverrides(merged);
  return merged;
}

const pending = new Set<string>();

function pendingOverrides(): OverrideMap {
  const cached = getCachedOverrides();
  return Object.fromEntries([...pending].filter((id) => cached[id]).map((id) => [id, cached[id]]));
}

export async function saveOverride(id: string, patch: InterviewOverride): Promise<void> {
  const cached = getCachedOverrides();
  cacheOverrides({ ...cached, [id]: { ...cached[id], ...patch } });
  pending.add(id);

  const response = await fetch(`${ENV_CONFIG.API_BASE}/interviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ id, patch }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.success) throw new Error(result.message || "Could not save");
  pending.delete(id);
}

export function legacyEdits(events: InterviewEvent[], overrides: OverrideMap): [string, InterviewOverride][] {
  return events
    .filter((event) => !overrides[event.calendarEventId])
    .map((event): [string, InterviewOverride] => {
      const patch: InterviewOverride = {};
      if (event.notes) patch.notes = event.notes;
      if (event.preparationScore != null) patch.preparationScore = event.preparationScore;
      if (event.outcome === "offer" || event.outcome === "rejected" || event.outcome === "advanced") {
        patch.outcome = event.outcome;
      }
      return [event.calendarEventId, patch];
    })
    .filter(([, patch]) => Object.keys(patch).length > 0);
}

export function applyOverrides(events: InterviewEvent[], overrides: OverrideMap): InterviewEvent[] {
  return events.map((event) => {
    const override = overrides[event.calendarEventId];
    return override ? { ...event, ...override } : event;
  });
}
