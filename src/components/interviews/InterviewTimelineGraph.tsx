import { useEffect, useMemo, useRef, useState } from "react";
import { InterviewEvent } from "@/types/interview";
import { buildInterviewTracks, InterviewTrack, STAGE_BUCKETS, TrackRound } from "@/lib/analytics/pipelineMetrics";
import {
  BUCKET_LABEL,
  buildTicks,
  DAY_MS,
  roundTime,
  shortDate,
  spreadPositions,
  timeBounds,
  useElementWidth,
} from "./timelineUtils";

interface InterviewTimelineGraphProps {
  events: InterviewEvent[];
  onSelectEvent: (event: InterviewEvent) => void;
}

type View = "multi" | "all";

const HEIGHT = 380;
const PX_PER_DAY = 3.5;
const LEGEND_LIMIT = 12;
const NUDGES = [0, 11, -11, 22, -22, 33, -33, 44, -44];
const PAD = { left: 112, top: 20, bottom: 44 };
const R = 10;
const DATE_PILL_W = 54;
const TRACK_COLORS = ["#2997ff", "#bf5af2", "#ff9f0a", "#30d158", "#ff375f", "#64d2ff", "#5e5ce6", "#ffb340"];
const RESULT_COLORS = { offer: "#30d158", rejected: "#ff453a" };
const LEVEL_INDEX = Object.fromEntries(STAGE_BUCKETS.map((b, i) => [b.key, i])) as Record<string, number>;

interface PlacedRound {
  round: TrackRound;
  dateX: number;
  x: number;
  y: number;
}

export function InterviewTimelineGraph({ events, onSelectEvent }: InterviewTimelineGraphProps) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [view, setView] = useState<View | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [tip, setTip] = useState<{ track: InterviewTrack; placed: PlacedRound } | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);

  const tracks = useMemo(() => buildInterviewTracks(events), [events]);
  const multiRound = useMemo(() => tracks.filter((track) => track.rounds.length > 1), [tracks]);
  const activeView: View = view ?? (multiRound.length > 0 ? "multi" : "all");
  const shown = activeView === "multi" ? multiRound : tracks;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const now = useMemo(() => Date.now(), [events]);
  const { min, max } = useMemo(
    () => timeBounds(shown.flatMap((track) => track.rounds.map(roundTime)), now),
    [shown, now]
  );

  const viewportW = Math.max(width - PAD.left, 1);
  const plotW =
    activeView === "all" ? Math.max(viewportW, Math.round(((max - min) / DAY_MS) * PX_PER_DAY)) : viewportW;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = plotH / STAGE_BUCKETS.length;
  const axisY = HEIGHT - PAD.bottom;
  const levelY = (idx: number) => PAD.top + (STAGE_BUCKETS.length - 1 - idx) * band + band / 2;
  const toX = (t: number) => R + ((t - min) / (max - min)) * (plotW - 2 * R);
  const ticks = useMemo(() => buildTicks(min, max, Math.max(4, Math.floor(plotW / 110))), [min, max, plotW]);
  const todayX = toX(now);
  const showToday = now >= min && now <= max;

  const placed = useMemo(() => {
    const slot = 2 * R + 2;
    const maxOffset = band / 2 - R;
    const offsets = [0, -slot, slot, -2 * slot, 2 * slot].filter((o) => Math.abs(o) <= maxOffset);
    const occupied: { x: number; y: number }[] = [];
    const clearance = (x: number, y: number) =>
      occupied.reduce((best, p) => Math.min(best, Math.hypot(p.x - x, p.y - y)), Infinity);

    return shown.map((track, i) => {
      const points: PlacedRound[] = [];
      track.rounds.forEach((round) => {
        const baseY = levelY(LEVEL_INDEX[round.bucket]);
        const dateX = toX(roundTime(round));
        const prev = points[points.length - 1];
        const targetY = prev && Math.abs(prev.y - baseY) <= maxOffset ? prev.y : baseY;
        const candidates = NUDGES.flatMap((dx) =>
          offsets.map((dy) => ({ x: Math.min(Math.max(dateX + dx, R), plotW - R), y: baseY + dy }))
        );
        const cost = (c: { x: number; y: number }) =>
          Math.abs(c.x - dateX) + Math.abs(c.y - targetY) * 1.2 + (prev && c.x <= prev.x ? 100 : 0);
        const free = candidates.filter((c) => clearance(c.x, c.y) >= 2 * R + 1);
        const spot = free.length
          ? free.reduce((best, c) => (cost(c) < cost(best) ? c : best))
          : candidates.reduce((best, c) => (clearance(c.x, c.y) > clearance(best.x, best.y) ? c : best));
        const point = { round, dateX, ...spot };
        occupied.push(point);
        points.push(point);
      });
      return { track, color: TRACK_COLORS[i % TRACK_COLORS.length], points };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, min, max, plotW, band]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const latestX = Math.max(0, ...placed.flatMap((line) => line.points.map((p) => p.x)));
    el.scrollLeft = latestX + 80 - el.clientWidth;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView, plotW, width > 0]);

  const activeId = focusId ?? hoverId;
  const ordered = [...placed].sort((a, b) => Number(a.track.id === activeId) - Number(b.track.id === activeId));
  const activeLine = placed.find((line) => line.track.id === activeId);

  const guides: PlacedRound[] = activeLine ? activeLine.points : tip ? [tip.placed] : [];
  const sortedGuides = [...guides].sort((a, b) => a.dateX - b.dateX);
  const pillXs = spreadPositions(
    sortedGuides.map((point) => point.dateX),
    DATE_PILL_W + 4,
    DATE_PILL_W / 2,
    plotW - DATE_PILL_W / 2
  );
  const guideLabels = sortedGuides.map((point, i) => ({ point, pillX: pillXs[i] }));
  const guideColor = activeLine?.color ?? (tip ? placed.find((l) => l.track.id === tip.track.id)?.color : undefined);

  const visibleLegend = legendOpen ? placed : placed.slice(0, LEGEND_LIMIT);

  const switchView = (next: View) => {
    setView(next);
    setFocusId(null);
    setHoverId(null);
    setTip(null);
    setLegendOpen(false);
  };

  const focusTrack = (trackId: string) => {
    const next = focusId === trackId ? null : trackId;
    setFocusId(next);
    const line = placed.find((l) => l.track.id === trackId);
    const el = scrollRef.current;
    if (next && line && el) {
      const xs = line.points.map((p) => p.x);
      const center = (Math.min(...xs) + Math.max(...xs)) / 2;
      el.scrollTo({ left: center - el.clientWidth / 2, behavior: "smooth" });
    }
  };

  if (events.length === 0) return null;

  return (
    <div className="iv-card">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
        <div>
          <div className="card-title">Interview Timeline</div>
          <p className="iv-row-meta mt-0.5">
            Stage by date for each role. Numbers show the round order.
            {activeView === "all" && " Scroll sideways for earlier dates."}
          </p>
        </div>
        <div className="iv-seg" role="tablist">
          <button
            type="button"
            className={activeView === "multi" ? "is-active" : ""}
            onClick={() => switchView("multi")}
          >
            Multi-round <span>{multiRound.length}</span>
          </button>
          <button type="button" className={activeView === "all" ? "is-active" : ""} onClick={() => switchView("all")}>
            All roles <span>{tracks.length}</span>
          </button>
        </div>
      </div>

      <div
        ref={ref}
        className="iv-graph"
        onMouseLeave={() => {
          setHoverId(null);
          setTip(null);
        }}
      >
        {width > 0 && (
          <>
            <svg className="iv-graph-yaxis" width={PAD.left} height={HEIGHT} aria-hidden="true">
              {STAGE_BUCKETS.map((bucket, idx) => (
                <text
                  key={bucket.key}
                  x={PAD.left - 14}
                  y={levelY(idx) + 4}
                  textAnchor="end"
                  className="iv-graph-axis-label"
                >
                  {bucket.label}
                </text>
              ))}
            </svg>

            <div
              ref={scrollRef}
              className="iv-graph-scroll iv-scroll"
              style={{ marginLeft: PAD.left }}
              onScroll={(e) => {
                setScrollLeft(e.currentTarget.scrollLeft);
                setTip(null);
              }}
            >
              <svg width={plotW} height={HEIGHT} role="img" aria-label="Interview stage timeline">
                {STAGE_BUCKETS.map((bucket, idx) => (
                  <line
                    key={bucket.key}
                    x1={0}
                    x2={plotW}
                    y1={levelY(idx)}
                    y2={levelY(idx)}
                    stroke="var(--border)"
                    strokeDasharray="4 4"
                  />
                ))}

                {ticks.map((tick) => (
                  <g key={tick.t}>
                    <line
                      x1={toX(tick.t)}
                      x2={toX(tick.t)}
                      y1={PAD.top}
                      y2={axisY}
                      stroke="var(--border)"
                      strokeOpacity={0.6}
                    />
                    <text
                      x={toX(tick.t)}
                      y={axisY + 20}
                      textAnchor="middle"
                      className="iv-graph-tick"
                      opacity={guides.length > 0 ? 0 : 1}
                    >
                      {tick.label}
                    </text>
                  </g>
                ))}

                <line x1={0} x2={plotW} y1={axisY} y2={axisY} stroke="var(--border-hover)" />

                {showToday && (
                  <g>
                    <line
                      x1={todayX}
                      x2={todayX}
                      y1={PAD.top - 6}
                      y2={axisY}
                      stroke="var(--accent)"
                      strokeDasharray="4 4"
                      strokeOpacity={0.6}
                    />
                    <text
                      x={todayX}
                      y={PAD.top - 9}
                      textAnchor={todayX > plotW - 24 ? "end" : "middle"}
                      className="iv-graph-today"
                    >
                      Today
                    </text>
                  </g>
                )}

                {guides.map((point) => (
                  <line
                    key={`guide-${point.round.stage}`}
                    x1={point.x}
                    x2={point.dateX}
                    y1={point.y + R}
                    y2={axisY}
                    stroke={guideColor}
                    strokeDasharray="3 3"
                    strokeOpacity={0.7}
                  />
                ))}

                {ordered.map(({ track, color, points }) =>
                  points.length > 1 ? (
                    <polyline
                      key={`line-${track.id}`}
                      points={points.map((p) => `${p.x},${p.y}`).join(" ")}
                      fill="none"
                      stroke={color}
                      strokeWidth={2.25}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      opacity={activeId !== null && track.id !== activeId ? 0.12 : 1}
                      style={{ transition: "opacity 0.2s" }}
                    />
                  ) : null
                )}

                {ordered.map(({ track, color, points }) => {
                  const faded = activeId !== null && track.id !== activeId;
                  return (
                    <g key={track.id} opacity={faded ? 0.12 : 1} style={{ transition: "opacity 0.2s" }}>
                      {points.map((point) => {
                        const hollow = point.round.isUpcoming;
                        const result = point.round.result;
                        const fill = result ? RESULT_COLORS[result] : color;
                        return (
                          <g
                            key={point.round.stage}
                            className="iv-graph-dot"
                            onMouseEnter={() => {
                              setHoverId(track.id);
                              setTip({ track, placed: point });
                            }}
                            onClick={() => onSelectEvent(point.round.event)}
                          >
                            <circle
                              cx={point.x}
                              cy={point.y}
                              r={R}
                              fill={hollow ? "var(--bg1)" : fill}
                              stroke={hollow ? color : "var(--bg1)"}
                              strokeWidth={hollow ? 1.75 : 2}
                              strokeDasharray={hollow ? "3 2" : undefined}
                            />
                            <text
                              x={point.x}
                              y={point.y + 3.5}
                              textAnchor="middle"
                              className="iv-graph-dot-label"
                              fill={hollow ? color : "#fff"}
                            >
                              {result === "offer" ? "✓" : result === "rejected" ? "✕" : point.round.stage}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  );
                })}

                {guideLabels.map(({ point, pillX }) => (
                  <g key={`date-${point.round.stage}`}>
                    <line
                      x1={point.dateX}
                      x2={pillX}
                      y1={axisY}
                      y2={axisY + 12}
                      stroke={guideColor}
                      strokeOpacity={0.7}
                    />
                    <circle cx={point.dateX} cy={axisY} r={2.5} fill={guideColor} />
                    <rect
                      x={pillX - DATE_PILL_W / 2}
                      y={axisY + 12}
                      width={DATE_PILL_W}
                      height={20}
                      rx={10}
                      fill="var(--bg1)"
                      stroke={guideColor}
                    />
                    <text x={pillX} y={axisY + 26} textAnchor="middle" className="iv-graph-date">
                      {shortDate(roundTime(point.round))}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          </>
        )}

        {tip && (
          <div
            className="iv-tl-tip"
            style={{ left: PAD.left + tip.placed.x - scrollLeft, top: tip.placed.y - R }}
            role="tooltip"
          >
            <div className="iv-tl-tip-title">
              {tip.placed.round.result === "offer"
                ? "Offer received"
                : tip.placed.round.result === "rejected"
                  ? "Rejected"
                  : `Round ${tip.placed.round.stage} · ${BUCKET_LABEL[tip.placed.round.bucket]}`}
            </div>
            <div>
              {tip.track.company} · {tip.track.role}
            </div>
            <div className="iv-tl-tip-meta">
              {new Date(roundTime(tip.placed.round)).toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </div>
          </div>
        )}
      </div>

      <div className="iv-graph-legend">
        {visibleLegend.map(({ track, color }) => (
          <button
            key={track.id}
            type="button"
            className={`iv-graph-chip${focusId === track.id ? " is-active" : ""}`}
            onMouseEnter={() => setHoverId(track.id)}
            onMouseLeave={() => setHoverId(null)}
            onClick={() => focusTrack(track.id)}
            title={`${track.company} · ${track.role}`}
          >
            <i style={{ background: color }} />
            {track.company}
            <span>{track.rounds.filter((round) => !round.result).length}</span>
          </button>
        ))}
        {placed.length > LEGEND_LIMIT && (
          <button type="button" className="iv-graph-chip iv-graph-more" onClick={() => setLegendOpen((open) => !open)}>
            {legendOpen ? "Show less" : `+${placed.length - LEGEND_LIMIT} more`}
          </button>
        )}
      </div>
    </div>
  );
}
