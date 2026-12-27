import { useState, useEffect, useRef } from "react";
import { InterviewEvent, InterviewOutcome, InterviewType } from "@/types/interview";
import { InterviewOverride } from "@/lib/interview-overrides";
import { getInterviewDisplayLocation, stripCalendarHtml } from "@/lib/google-calendar/location";
import { X, Calendar, Clock, Video, MapPin, Check, Loader2, CloudOff, ChevronDown } from "lucide-react";

export type SaveState = "idle" | "saving" | "saved" | "error";

interface InterviewDetailDrawerProps {
  event: InterviewEvent | null;
  isOpen: boolean;
  onClose: () => void;
  onChange: (event: InterviewEvent, patch: InterviewOverride) => void;
  saveState: SaveState;
}

const OUTCOMES: { value: InterviewOutcome; label: string; className?: string }[] = [
  { value: "waiting", label: "Waiting" },
  { value: "advanced", label: "Advanced" },
  { value: "offer", label: "Offer", className: "is-offer" },
  { value: "rejected", label: "Rejected", className: "is-rejected" },
];

const STAGES: { value: InterviewType; label: string }[] = [
  { value: "recruiter", label: "Recruiter screen" },
  { value: "hiring_manager", label: "Hiring manager" },
  { value: "technical", label: "Technical" },
  { value: "coding", label: "Coding" },
  { value: "system_design", label: "System design" },
  { value: "behavioral", label: "Behavioral" },
  { value: "take_home", label: "Take-home" },
  { value: "onsite", label: "Onsite" },
  { value: "final", label: "Final round" },
  { value: "other", label: "Other" },
];

const toDateInput = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "saving")
    return (
      <span className="iv-save-state">
        <Loader2 className="h-3 w-3 animate-spin" /> Saving
      </span>
    );
  if (state === "saved")
    return (
      <span className="iv-save-state">
        <Check className="h-3 w-3 text-[var(--green)]" /> Saved
      </span>
    );
  if (state === "error")
    return (
      <span className="iv-save-state" style={{ color: "#ff453a" }} title="Saved on this device only. Log in again to sync.">
        <CloudOff className="h-3 w-3" /> Not synced
      </span>
    );
  return null;
}

export function InterviewDetailDrawer({ event, isOpen, onClose, onChange, saveState }: InterviewDetailDrawerProps) {
  const [notes, setNotes] = useState("");
  const [logoFailed, setLogoFailed] = useState(false);
  const notesTimer = useRef<number>();
  const eventId = event?.id;

  useEffect(() => {
    setNotes(event?.notes || "");
    setLogoFailed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [isOpen, onClose]);

  if (!isOpen || !event) return null;

  const updateNotes = (value: string) => {
    setNotes(value);
    window.clearTimeout(notesTimer.current);
    notesTimer.current = window.setTimeout(() => onChange(event, { notes: value }), 500);
  };

  const isDecision = (value: InterviewOutcome) => value === "offer" || value === "rejected";
  const setOutcome = (next: InterviewOutcome) =>
    onChange(event, {
      outcome: next,
      outcomeAt: isDecision(next) ? (event.outcomeAt ?? new Date().toISOString()) : null,
    });
  const decisionDate = event.outcomeAt ? toDateInput(new Date(event.outcomeAt)) : "";

  const startDate = new Date(event.start);
  const location = getInterviewDisplayLocation(event);
  const synopsis = stripCalendarHtml(event.calendarDescription || "");
  const outcome = event.outcome === "unknown" ? "waiting" : event.outcome;
  const initials = event.company
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className="iv-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="iv-card iv-modal-card w-full max-w-[420px] max-h-[min(86vh,640px)] text-[var(--text)] flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-200"
        style={{ padding: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-5 pb-4 border-b border-[var(--border)] shrink-0">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl border border-[var(--border)] bg-[var(--bg3)] flex items-center justify-center overflow-hidden shrink-0 text-xs font-semibold text-[var(--accent)]">
              {event.companyLogo && !logoFailed ? (
                <img
                  src={event.companyLogo}
                  alt=""
                  className="h-6 w-6 object-contain"
                  onError={() => setLogoFailed(true)}
                />
              ) : (
                initials
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-[16px] font-semibold tracking-tight truncate">{event.company}</h3>
              <p className="text-xs text-[var(--text2)] truncate">{event.role}</p>
            </div>
            <button onClick={onClose} className="theme-btn shrink-0" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="iv-detail-meta mt-3">
            <span className="iv-badge" style={{ padding: "2px 8px" }}>
              Round {event.stage} of {event.totalStages}
            </span>
            <span>
              <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" />
              {startDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
            </span>
            <span>
              <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
              {startDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} · {event.durationMinutes} min
            </span>
          </div>
        </div>

        <div className="iv-modal-body iv-scroll px-5 py-4 space-y-4">
          {(location || event.meetingUrl) && (
            <div className="iv-detail-meta">
              {event.meetingUrl && (
                <a href={event.meetingUrl} target="_blank" rel="noopener noreferrer" className="text-[var(--accent)]">
                  <Video className="h-3.5 w-3.5" /> Join meeting
                </a>
              )}
              {location && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0"
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                  <span className="truncate">{location}</span>
                </a>
              )}
            </div>
          )}

          <div>
            <span className="iv-detail-label">Outcome</span>
            <div className="iv-seg iv-seg-full" role="radiogroup">
              {OUTCOMES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={outcome === option.value}
                  className={`${outcome === option.value ? "is-active" : ""} ${option.className ?? ""}`}
                  onClick={() => setOutcome(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {isDecision(outcome) && (
              <label className="iv-detail-meta mt-2.5" htmlFor="iv-decision-date">
                <span className="text-[var(--text3)]">{outcome === "offer" ? "Offer received on" : "Rejected on"}</span>
                <input
                  id="iv-decision-date"
                  type="date"
                  value={decisionDate}
                  min={toDateInput(startDate)}
                  onChange={(e) =>
                    e.target.value && onChange(event, { outcomeAt: new Date(`${e.target.value}T12:00:00`).toISOString() })
                  }
                  className="iv-select text-sm"
                  style={{ width: "auto", padding: "4px 10px" }}
                />
              </label>
            )}
          </div>

          <div>
            <label className="iv-detail-label" htmlFor="iv-stage">
              Stage
            </label>
            <select
              id="iv-stage"
              value={event.interviewType}
              onChange={(e) => onChange(event, { interviewType: e.target.value as InterviewType })}
              className="iv-select text-sm"
            >
              {STAGES.map((stage) => (
                <option key={stage.value} value={stage.value}>
                  {stage.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="iv-detail-label" htmlFor="iv-notes">
              Notes
            </label>
            <textarea
              id="iv-notes"
              rows={3}
              value={notes}
              onChange={(e) => updateNotes(e.target.value)}
              placeholder="Topics, feedback, follow-ups…"
              className="iv-textarea resize-none text-sm"
            />
          </div>

          {event.interviewers.length > 0 && (
            <div>
              <span className="iv-detail-label">With</span>
              <p className="text-xs text-[var(--text2)] leading-relaxed">
                {event.interviewers.map((inv) => inv.name || inv.email).join(", ")}
              </p>
            </div>
          )}

          {synopsis && (
            <details className="group text-xs">
              <summary className="iv-detail-label inline-flex items-center gap-1 cursor-pointer list-none" style={{ marginBottom: 0 }}>
                Invite details
                <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-[var(--text2)] leading-relaxed whitespace-pre-wrap">{synopsis}</p>
            </details>
          )}
        </div>

        <div className="px-5 py-2.5 border-t border-[var(--border)] shrink-0 flex justify-between items-center">
          <span className="text-[11px] text-[var(--text3)]">Changes save automatically</span>
          <SaveIndicator state={saveState} />
        </div>
      </div>
    </div>
  );
}
