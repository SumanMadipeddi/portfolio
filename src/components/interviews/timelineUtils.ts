import { useEffect, useState } from "react";
import { STAGE_BUCKETS, StageBucket, TrackRound } from "@/lib/analytics/pipelineMetrics";

export const DAY_MS = 86400000;

export const BUCKET_LABEL = Object.fromEntries(STAGE_BUCKETS.map((b) => [b.key, b.label])) as Record<
  StageBucket,
  string
>;

export const roundTime = (round: TrackRound) => round.at ?? new Date(round.event.start).getTime();

export function useElementWidth<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  return { ref: setNode, width };
}

export function timeBounds(times: number[], now: number): { min: number; max: number } {
  if (times.length === 0) return { min: now - 30 * DAY_MS, max: now };
  const lo = Math.min(...times);
  const hi = Math.max(...times, now);
  const pad = Math.max((hi - lo) * 0.03, 3 * DAY_MS);
  return { min: lo - pad, max: hi + pad };
}

export function spreadPositions(xs: number[], minGap: number, minX: number, maxX: number): number[] {
  const out: number[] = [];
  xs.forEach((x, i) => out.push(i === 0 ? Math.max(x, minX) : Math.max(x, out[i - 1] + minGap)));
  for (let i = out.length - 1; i >= 0; i--) {
    const limit = i === out.length - 1 ? maxX : out[i + 1] - minGap;
    if (out[i] > limit) out[i] = limit;
  }
  return out;
}

export function buildTicks(min: number, max: number, maxTicks = 6): { t: number; label: string }[] {
  const spanDays = (max - min) / DAY_MS;
  const cursor = new Date(min);
  cursor.setDate(1);
  cursor.setHours(0, 0, 0, 0);
  if (cursor.getTime() < min) cursor.setMonth(cursor.getMonth() + 1);

  const months: number[] = [];
  while (cursor.getTime() <= max) {
    months.push(cursor.getTime());
    cursor.setMonth(cursor.getMonth() + 1);
  }
  const step = Math.max(1, Math.ceil(months.length / maxTicks));
  return months
    .filter((_, i) => i % step === 0)
    .map((t) => {
      const date = new Date(t);
      const month = date.toLocaleDateString("en-US", { month: "short" });
      return {
        t,
        label: spanDays > 120 ? `${month} '${String(date.getFullYear()).slice(-2)}` : `${month} ${date.getDate()}`,
      };
    });
}

export function shortDate(t: number): string {
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
