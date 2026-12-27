import { InterviewEvent, InterviewType } from "@/types/interview";

const DAY_MS = 1000 * 60 * 60 * 24;
const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

const startMs = (evt: InterviewEvent) => new Date(evt.start).getTime();

function eventRichness(evt: InterviewEvent): number {
  return (evt.companyDomain ? 2 : 0) + (evt.roleDetected ? 1 : 0) + (evt.confidenceScore ?? 0);
}

function dropDuplicateEvents(events: InterviewEvent[]): InterviewEvent[] {
  const kept: InterviewEvent[] = [];
  [...events]
    .sort((a, b) => eventRichness(b) - eventRichness(a))
    .forEach((evt) => {
      const isCopy = kept.some(
        (k) => k.companyId === evt.companyId && Math.abs(startMs(k) - startMs(evt)) <= DUPLICATE_WINDOW_MS
      );
      if (!isCopy) kept.push(evt);
    });
  return kept;
}

const isPlainBrand = (name: string) => /^[A-Z][a-z0-9]*$/.test(name);

function unifyCompanyNames(events: InterviewEvent[]): InterviewEvent[] {
  const namesByCompany = new Map<string, Map<string, number>>();
  events.forEach((evt) => {
    const counts = namesByCompany.get(evt.companyId) || new Map<string, number>();
    counts.set(evt.company, (counts.get(evt.company) || 0) + 1);
    namesByCompany.set(evt.companyId, counts);
  });

  const chosen = new Map<string, string>();
  namesByCompany.forEach((counts, companyId) => {
    const [best] = [...counts.entries()].sort(
      (a, b) => Number(isPlainBrand(a[0])) - Number(isPlainBrand(b[0])) || b[1] - a[1]
    );
    chosen.set(companyId, best[0]);
  });

  return events.map((evt) => {
    const company = chosen.get(evt.companyId) ?? evt.company;
    if (evt.roleDetected !== false || company === "Unknown company") return { ...evt, company };
    return {
      ...evt,
      company,
      role: `${company} interview`,
      roleId: `role-${evt.companyId.replace(/^comp-/, "")}-interview`,
    };
  });
}

function assignMissingRoles(events: InterviewEvent[]): InterviewEvent[] {
  const anchorsByCompany = new Map<string, InterviewEvent[]>();
  events
    .filter((evt) => evt.roleDetected)
    .forEach((evt) => {
      if (!anchorsByCompany.has(evt.companyId)) anchorsByCompany.set(evt.companyId, []);
      anchorsByCompany.get(evt.companyId)!.push(evt);
    });

  return events.map((evt) => {
    if (evt.roleDetected !== false) return evt;
    const anchors = (anchorsByCompany.get(evt.companyId) || []).sort((a, b) => startMs(a) - startMs(b));
    if (anchors.length === 0) return evt;
    const before = anchors.filter((a) => startMs(a) <= startMs(evt));
    const anchor = before.length > 0 ? before[before.length - 1] : anchors[0];
    return { ...evt, role: anchor.role, roleId: anchor.roleId, roleCategory: anchor.roleCategory };
  });
}

const TECHNICAL_TYPES = new Set<InterviewType>(["technical", "coding", "system_design", "take_home"]);

function numberRounds(series: InterviewEvent[]): InterviewEvent[] {
  series.sort((a, b) => startMs(a) - startMs(b));

  let prevStage = 0;
  let prevRoundStart: number | null = null;
  let finalReached = false;
  let technicalReached = false;

  const numbered = series.map((evt) => {
    const hint = evt.roundHint ?? null;
    const stage =
      hint !== null && hint === prevStage ? prevStage : hint !== null && hint > prevStage ? hint : prevStage + 1;

    const isNewRound = stage !== prevStage;
    const daysSincePreviousRound =
      isNewRound && prevRoundStart !== null ? Math.max(1, Math.round((startMs(evt) - prevRoundStart) / DAY_MS)) : null;
    if (isNewRound) prevRoundStart = startMs(evt);
    prevStage = stage;

    let interviewType = evt.interviewType;
    if (interviewType === "other") {
      interviewType =
        stage === 1
          ? "recruiter"
          : finalReached
            ? "final"
            : technicalReached || evt.durationMinutes > 30
              ? "technical"
              : "recruiter";
    }
    if (evt.isFinalRound || interviewType === "final" || interviewType === "onsite") finalReached = true;
    if (TECHNICAL_TYPES.has(interviewType)) technicalReached = true;

    return { ...evt, stage, interviewType, daysSincePreviousRound };
  });

  const totalStages = Math.max(...numbered.map((evt) => evt.stage));
  return numbered.map((evt) => ({ ...evt, totalStages }));
}

export function recalculateStagesForEvents(events: InterviewEvent[]): InterviewEvent[] {
  const grouped = new Map<string, InterviewEvent[]>();

  assignMissingRoles(unifyCompanyNames(dropDuplicateEvents(events))).forEach((evt) => {
    const key = `${evt.companyId}__${evt.roleId}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(evt);
  });

  return Array.from(grouped.values()).flatMap((series) => numberRounds(series));
}

export type StageBucket = "screen" | "technical" | "final" | "offer";

export const STAGE_BUCKETS: { key: StageBucket; label: string; color: string }[] = [
  { key: "screen", label: "Screen", color: "#2997ff" },
  { key: "technical", label: "Technical", color: "#bf5af2" },
  { key: "final", label: "Final / Onsite", color: "#ff9f0a" },
  { key: "offer", label: "Offer", color: "#30d158" },
];

const BUCKET_RANK: Record<StageBucket, number> = { screen: 0, technical: 1, final: 2, offer: 3 };

export function stageBucket(evt: InterviewEvent): StageBucket {
  const type = evt.interviewType;
  if (type === "final" || type === "onsite" || type === "reference") return "final";
  if (type === "technical" || type === "coding" || type === "system_design" || type === "take_home") return "technical";
  return "screen";
}

export type TrackStatus = "upcoming" | "active" | "quiet" | "offer" | "rejected";

export interface TrackRound {
  stage: number;
  bucket: StageBucket;
  event: InterviewEvent;
  eventCount: number;
  isUpcoming: boolean;
  at?: number;
  result?: "offer" | "rejected";
}

export interface InterviewTrack {
  id: string;
  company: string;
  companyId: string;
  role: string;
  roleId: string;
  rounds: TrackRound[];
  furthest: StageBucket;
  lastAt: number;
  nextAt: number | null;
  status: TrackStatus;
}

const QUIET_AFTER_DAYS = 14;

export function buildInterviewTracks(events: InterviewEvent[], now = Date.now()): InterviewTrack[] {
  const grouped = new Map<string, InterviewEvent[]>();
  events.forEach((evt) => {
    const key = `${evt.companyId}__${evt.roleId}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(evt);
  });

  const tracks = Array.from(grouped.entries()).map(([id, series]): InterviewTrack => {
    series.sort((a, b) => startMs(a) - startMs(b));

    const byStage = new Map<number, InterviewEvent[]>();
    series.forEach((evt) => {
      if (!byStage.has(evt.stage)) byStage.set(evt.stage, []);
      byStage.get(evt.stage)!.push(evt);
    });
    const rounds: TrackRound[] = Array.from(byStage.entries())
      .sort(([a], [b]) => a - b)
      .map(([stage, group]) => {
        const event = group[group.length - 1];
        return { stage, bucket: stageBucket(event), event, eventCount: group.length, isUpcoming: startMs(event) > now };
      });

    const decisionAt = (evt: InterviewEvent) =>
      Math.max(evt.outcomeAt ? new Date(evt.outcomeAt).getTime() : startMs(evt) + DAY_MS, startMs(evt));
    const offerEvent = series.find((evt) => evt.outcome === "offer");
    const rejectedEvent = [...series].reverse().find((evt) => evt.outcome === "rejected");
    const decision = offerEvent ?? rejectedEvent;
    if (decision) {
      const result = offerEvent ? "offer" : "rejected";
      rounds.push({
        stage: rounds.length + 1,
        bucket: result === "offer" ? "offer" : rounds[rounds.length - 1].bucket,
        event: decision,
        eventCount: 0,
        isUpcoming: false,
        at: decisionAt(decision),
        result,
      });
    }

    const furthest = rounds.reduce<StageBucket>(
      (best, round) => (BUCKET_RANK[round.bucket] > BUCKET_RANK[best] ? round.bucket : best),
      "screen"
    );
    const past = series.filter((evt) => startMs(evt) <= now);
    const upcoming = series.filter((evt) => startMs(evt) > now);
    const lastAt = startMs(past[past.length - 1] ?? series[series.length - 1]);
    const nextAt = upcoming.length > 0 ? startMs(upcoming[0]) : null;
    const latest = series[series.length - 1];

    const status: TrackStatus =
      offerEvent
        ? "offer"
        : rejectedEvent
          ? "rejected"
          : nextAt !== null
            ? "upcoming"
            : now - lastAt <= QUIET_AFTER_DAYS * DAY_MS
              ? "active"
              : "quiet";

    return {
      id,
      company: latest.company,
      companyId: latest.companyId,
      role: latest.role,
      roleId: latest.roleId,
      rounds,
      furthest,
      lastAt,
      nextAt,
      status,
    };
  });

  return tracks.sort((a, b) => {
    if (a.nextAt !== null && b.nextAt !== null) return a.nextAt - b.nextAt;
    if (a.nextAt !== null) return -1;
    if (b.nextAt !== null) return 1;
    return b.lastAt - a.lastAt;
  });
}

export function computeFunnel(tracks: InterviewTrack[]): { key: StageBucket; label: string; color: string; count: number }[] {
  return STAGE_BUCKETS.map((bucket) => ({
    ...bucket,
    count: tracks.filter((track) => BUCKET_RANK[track.furthest] >= BUCKET_RANK[bucket.key]).length,
  }));
}
