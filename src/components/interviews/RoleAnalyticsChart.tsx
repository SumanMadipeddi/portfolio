import { useMemo } from "react";
import { InterviewEvent } from "@/types/interview";
import { computeRoleCategoryAnalytics } from "@/lib/analytics/roleMetrics";

interface RoleAnalyticsChartProps {
  events: InterviewEvent[];
}

function pipelineProgress(item: {
  recruiterCount: number;
  technicalCount: number;
  finalCount: number;
  offerCount: number;
}) {
  if (item.offerCount > 0) return 100;
  if (item.finalCount > 0) return 75;
  if (item.technicalCount > 0) return 50;
  if (item.recruiterCount > 0) return 25;
  return 0;
}

export function RoleAnalyticsChart({ events }: RoleAnalyticsChartProps) {
  const analytics = useMemo(() => {
    return computeRoleCategoryAnalytics(events)
      .map((item) => ({
        ...item,
        totalRounds: item.recruiterCount + item.technicalCount + item.finalCount + item.offerCount,
      }))
      .filter((item) => item.totalRounds > 0)
      .sort((a, b) => b.lastInterviewAt - a.lastInterviewAt || b.totalRounds - a.totalRounds);
  }, [events]);

  return (
    <div className="iv-card">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <div className="card-title">Interview Activity</div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text2)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#2997ff]" />
            Recruiter
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#bf5af2]" />
            Technical
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff9f0a]" />
            Final / Onsite
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#30d158]" />
            Offers
          </span>
        </div>
      </div>

      <div className="iv-activity-list iv-scroll">
        {analytics.length === 0 && (
          <p className="iv-row-meta">
            Sync Calendar to pull role titles from invite names, descriptions, and interviewer email
            domains.
          </p>
        )}
        {analytics.map((item) => {
          const { totalRounds } = item;
          const progress = pipelineProgress(item);
          const companyLabel = item.company && item.company !== "Unknown company" ? item.company : null;
          const stages = [
            item.recruiterCount > 0 && {
              key: "recruiter",
              count: item.recruiterCount,
              color: "#2997ff",
              title: `Recruiter Screens: ${item.recruiterCount}`,
              label: "Recruiter",
              percent: "25%",
              percentColor: "#2997ff",
            },
            item.technicalCount > 0 && {
              key: "technical",
              count: item.technicalCount,
              color: "#bf5af2",
              title: `Technical Rounds: ${item.technicalCount}`,
              label: "Tech",
              percent: "50%",
              percentColor: "#bf5af2",
            },
            item.finalCount > 0 && {
              key: "final",
              count: item.finalCount,
              color: "#ff9f0a",
              title: `Final / Onsite: ${item.finalCount}`,
              label: "Final",
              percent: "75%",
              percentColor: "#ff9f0a",
            },
            item.offerCount > 0 && {
              key: "offer",
              count: item.offerCount,
              color: "#30d158",
              title: `Offers: ${item.offerCount}`,
              label: "Offer",
              percent: "100%",
              percentColor: "#30d158",
            },
          ].filter(Boolean) as Array<{
            key: string;
            count: number;
            color: string;
            title: string;
            label: string;
            percent: string;
            percentColor: string;
          }>;

          return (
            <div
              key={`${item.company || ""}::${item.category}`}
              className="iv-row"
              style={{ cursor: "default", alignItems: "stretch", flexDirection: "column", gap: 10 }}
            >
              <div className="flex items-center justify-between w-full gap-3">
                <span className="iv-row-title flex flex-col items-start gap-0.5 min-w-0">
                  <span className="truncate">{item.category}</span>
                  {companyLabel && (
                    <span className="iv-row-meta font-normal normal-case tracking-normal">{companyLabel}</span>
                  )}
                </span>
                <span className="iv-row-meta shrink-0">
                  {totalRounds} {totalRounds === 1 ? "round" : "rounds"}
                  {` · ${progress}%`}
                  {item.offerCount > 0 ? ` · ${item.offerCount} offer` : ""}
                </span>
              </div>

              <div className="w-full">
                <div className="h-6 w-full rounded-full bg-[var(--bg3)] p-0.5">
                  <div className="h-full flex gap-0.5 min-w-0" style={{ width: `${Math.max(progress, 8)}%` }}>
                    {stages.map((stage) => (
                      <div
                        key={stage.key}
                        style={{ flexGrow: stage.count, background: stage.color }}
                        className="h-full min-w-[22px] rounded-full flex items-center justify-center text-[10px] font-semibold text-white"
                        title={stage.title}
                      >
                        {stage.count}
                      </div>
                    ))}
                  </div>
                </div>
                {stages.length > 0 && (
                  <div className="flex gap-0.5 mt-1" style={{ width: `${Math.max(progress, 8)}%` }}>
                    {stages.map((stage) => (
                      <div
                        key={`${stage.key}-label`}
                        style={{ flexGrow: stage.count, flexBasis: 0 }}
                        className="min-w-[22px] text-center text-[10px] leading-tight"
                      >
                        {stage.percent ? (
                          <>
                            <div className="truncate" style={{ color: stage.percentColor }}>
                              {stage.label}
                            </div>
                            <div className="font-medium" style={{ color: stage.percentColor }}>
                              {stage.percent}
                            </div>
                          </>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
