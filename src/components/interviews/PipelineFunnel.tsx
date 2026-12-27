import { useMemo } from "react";
import { InterviewEvent } from "@/types/interview";
import { buildInterviewTracks, computeFunnel } from "@/lib/analytics/pipelineMetrics";

interface PipelineFunnelProps {
  events: InterviewEvent[];
}

export function PipelineFunnel({ events }: PipelineFunnelProps) {
  const funnel = useMemo(() => computeFunnel(buildInterviewTracks(events)), [events]);
  const top = funnel[0]?.count ?? 0;

  return (
    <div className="iv-card iv-card-sm">
      <div className="flex items-baseline justify-between gap-3 mb-4">
        <div>
          <div className="card-title">Furthest Stage Reached</div>
          <p className="iv-row-meta mt-0.5">Roles that got at least this far · % moved on from the stage above</p>
        </div>
        <span className="iv-row-meta shrink-0">
          {top} {top === 1 ? "role" : "roles"}
        </span>
      </div>

      {top === 0 ? (
        <p className="iv-row-meta">Sync Calendar to see how far each role has progressed.</p>
      ) : (
        <div className="iv-funnel">
          {funnel.map((stage, idx) => {
            const prev = idx > 0 ? funnel[idx - 1].count : null;
            const conversion = prev ? Math.round((stage.count / prev) * 100) : null;
            return (
              <div key={stage.key} className="iv-funnel-row">
                <span className="iv-funnel-label">{stage.label}</span>
                <div className="iv-funnel-track">
                  {stage.count > 0 && (
                    <div
                      className="iv-funnel-fill"
                      style={{ width: `${(stage.count / top) * 100}%`, background: stage.color }}
                    />
                  )}
                </div>
                <span className="iv-funnel-count">{stage.count}</span>
                <span className="iv-funnel-rate">{conversion === null ? "" : `${conversion}%`}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
